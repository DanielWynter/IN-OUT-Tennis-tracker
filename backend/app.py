from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import os
import cv2
import json
import shutil
from datetime import datetime
import uuid
from werkzeug.utils import secure_filename
import numpy as np
import subprocess
import threading

app = Flask(__name__)
CORS(app, origins=["http://localhost:5173", "http://127.0.0.1:5173"])

# Configuration
UPLOAD_DIR = 'uploads'
RESULTS_DIR = 'results'
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(RESULTS_DIR, exist_ok=True)

ALLOWED_EXTENSIONS = {'mp4', 'avi', 'mov', 'mkv', 'MP4', 'AVI', 'MOV', 'MKV'}

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def extract_first_frame(video_path, output_path):
    """Extrae el primer frame SIN redimensionar"""
    print(f"[DEBUG] Extracting first frame WITHOUT resizing: {video_path}")
    try:
        cap = cv2.VideoCapture(video_path)
        if cap.isOpened():
            ret, frame = cap.read()
            if ret:
                # Guardar el frame ORIGINAL, sin redimensionar
                cv2.imwrite(output_path, frame)
                
                metadata = {
                    'original_width': frame.shape[1],
                    'original_height': frame.shape[0],
                    'preview_width': frame.shape[1],  # MISMO tamaño
                    'preview_height': frame.shape[0],
                    'scale_factor': 1.0  # Sin escalado
                }
                
                # Guardar metadata
                metadata_path = output_path.replace('.jpg', '_metadata.json')
                with open(metadata_path, 'w') as f:
                    json.dump(metadata, f, indent=2)
                
                cap.release()
                print(f"[DEBUG] Preview guardado SIN redimensionar: {frame.shape[1]}x{frame.shape[0]}")
                return True, metadata
        cap.release()
    except Exception as e:
        print(f"[DEBUG] Error: {e}")
    
    # Fallback
    dummy = np.zeros((600, 800, 3), dtype=np.uint8)
    cv2.imwrite(output_path, dummy)
    return True, {
        'original_width': 800,
        'original_height': 600,
        'preview_width': 800,
        'preview_height': 600,
        'scale_factor': 1.0
    }

def run_real_ball_tracker(session_id, video_path, court_config_path, results_dir):
    """
    Ejecuta el script real de ball_tracker.py
    """
    print(f"\n{'='*60}")
    print(f"[BALL TRACKER] Iniciando procesamiento para sesión: {session_id}")
    print(f"[BALL TRACKER] Video: {video_path}")
    print(f"[BALL TRACKER] Config: {court_config_path}")
    print(f"[BALL TRACKER] Results dir: {results_dir}")
    
    try:
        # Ruta al script ball_tracker.py
        script_dir = os.path.dirname(os.path.abspath(__file__))
        ball_tracker_script = os.path.join(script_dir, "ball_tracker.py")
        
        # Crear archivo de log
        log_file = os.path.join(results_dir, "ball_tracker.log")
        
        # Ejecutar el script
        print(f"[BALL TRACKER] Ejecutando: python3 {ball_tracker_script} {video_path} {court_config_path}")
        
        with open(log_file, 'w') as log:
            process = subprocess.Popen(
                ['python3', ball_tracker_script, video_path, court_config_path],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
                universal_newlines=True
            )
            
            # Capturar salida en tiempo real
            for line in process.stdout:
                print(f"[BALL TRACKER] {line.strip()}")
                log.write(line)
                log.flush()
            
            process.wait()
            return_code = process.returncode
        
        print(f"[BALL TRACKER] Proceso terminado con código: {return_code}")
        
        if return_code == 0:
            print(f"[SUCCESS] Procesamiento completado exitosamente")
            return True
        else:
            print(f"[ERROR] Error en la ejecución del script")
            return False
            
    except Exception as e:
        print(f"[ERROR] Error ejecutando ball tracker: {e}")
        import traceback
        traceback.print_exc()
        return False

def run_ball_tracker_in_background(session_id, video_path, court_config_path, results_dir):
    """Ejecuta el ball tracker en un hilo separado"""
    def run():
        success = run_real_ball_tracker(session_id, video_path, court_config_path, results_dir)
        
        # Guardar estado del procesamiento
        status_file = os.path.join(results_dir, "processing_status.json")
        with open(status_file, 'w') as f:
            json.dump({
                'session_id': session_id,
                'completed': True,
                'success': success,
                'timestamp': datetime.now().isoformat()
            }, f, indent=2)
        
        if success:
            print(f"[BACKGROUND] Procesamiento completado exitosamente para sesión: {session_id}")
        else:
            print(f"[BACKGROUND] Procesamiento falló para sesión: {session_id}")
    
    # Iniciar el hilo
    thread = threading.Thread(target=run)
    thread.daemon = True
    thread.start()
    
    return True

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({'status': 'healthy'})

@app.route('/api/upload', methods=['POST', 'OPTIONS'])
def upload_video():
    if request.method == 'OPTIONS':
        response = jsonify({'status': 'ok'})
        response.headers.add('Access-Control-Allow-Origin', 'http://localhost:5173')
        response.headers.add('Access-Control-Allow-Methods', 'POST, OPTIONS')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
        return response
    
    print("=== UPLOAD START ===")
    
    try:
        if 'video' not in request.files:
            print("❌ No video in request.files")
            return jsonify({'error': 'No video file provided'}), 400
        
        file = request.files['video']
        
        if file.filename == '':
            print("❌ Empty filename")
            return jsonify({'error': 'No video selected'}), 400
        
        print(f"📄 Filename: {file.filename}")
        print(f"📦 Content type: {file.content_type}")
        print(f"📊 File size from request: {file.content_length}")
        
        if not allowed_file(file.filename):
            print(f"❌ File not allowed: {file.filename}")
            allowed = ', '.join(ALLOWED_EXTENSIONS)
            return jsonify({'error': f'File type not allowed. Use: {allowed}'}), 400
        
        # Generate unique session ID
        session_id = str(uuid.uuid4())[:8]
        
        # Create session directory
        session_dir = os.path.join(UPLOAD_DIR, session_id)
        os.makedirs(session_dir, exist_ok=True)
        print(f"📁 Session dir: {session_dir}")
        
        # Save video with secure filename
        original_filename = secure_filename(file.filename)
        video_path = os.path.join(session_dir, original_filename)
        
        print(f"💾 Saving to: {video_path}")
        file.save(video_path)
        
        if not os.path.exists(video_path):
            print("❌ File not saved")
            return jsonify({'error': 'Failed to save file'}), 500
        
        file_size = os.path.getsize(video_path)
        print(f"✅ File saved. Size: {file_size} bytes")
        
        # Extract first frame for preview CON METADATA
        preview_path = os.path.join(session_dir, 'preview.jpg')
        success, metadata = extract_first_frame(video_path, preview_path)
        
        if not success:
            print("⚠️ Could not extract preview, creating dummy...")
        
        print("=== UPLOAD SUCCESS ===")
        
        return jsonify({
            'success': True,
            'session_id': session_id,
            'preview_url': f'/api/session/{session_id}/preview',
            'preview_metadata_url': f'/api/session/{session_id}/preview-metadata',
            'message': 'Video uploaded successfully!',
            'metadata': metadata
        })
        
    except Exception as e:
        print(f"❌ Upload error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': f'Server error: {str(e)}'}), 500

@app.route('/api/session/<session_id>/preview')
def get_preview(session_id):
    session_dir = os.path.join(UPLOAD_DIR, session_id)
    preview_path = os.path.join(session_dir, 'preview.jpg')
    
    if os.path.exists(preview_path):
        return send_from_directory(session_dir, 'preview.jpg')
    else:
        return jsonify({'error': 'Preview not found'}), 404

@app.route('/api/session/<session_id>/preview-metadata')
def get_preview_metadata(session_id):
    session_dir = os.path.join(UPLOAD_DIR, session_id)
    metadata_path = os.path.join(session_dir, 'preview.jpg_metadata.json')
    
    if os.path.exists(metadata_path):
        with open(metadata_path, 'r') as f:
            metadata = json.load(f)
        return jsonify(metadata)
    else:
        # Si no hay metadata, devolver valores por defecto
        return jsonify({
            'original_width': 800,
            'original_height': 450,
            'preview_width': 800,
            'preview_height': 450,
            'scale_factor': 1.0
        })

@app.route('/api/session/<session_id>/mark-corners', methods=['POST', 'OPTIONS'])
def mark_corners(session_id):
    if request.method == 'OPTIONS':
        response = jsonify({'status': 'ok'})
        response.headers.add('Access-Control-Allow-Origin', 'http://localhost:5173')
        response.headers.add('Access-Control-Allow-Methods', 'POST, OPTIONS')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
        return response
    
    try:
        print(f"\n{'='*60}")
        print(f"[MARK_CORNERS] Procesando esquinas para sesión: {session_id}")
        
        data = request.json
        corners = data.get('corners')
        
        if not corners or len(corners) != 4:
            return jsonify({'error': 'Exactly 4 corners are required'}), 400
        
        print(f"[DEBUG] Corners recibidos del frontend: {corners}")
        
        # ============================================
        # 1. Procesar coordenadas del frontend
        # ============================================
        processed_corners = []
        for i, corner in enumerate(corners):
            if isinstance(corner, dict) and 'x' in corner and 'y' in corner:
                # Formato {x: val, y: val}
                x = float(corner['x'])
                y = float(corner['y'])
                processed_corners.append({'x': x, 'y': y})
            else:
                print(f"[ERROR] Formato de corner {i+1} no reconocido: {corner}")
                return jsonify({'error': f'Invalid corner format at position {i+1}'}), 400
        
        print(f"[DEBUG] Corners procesados: {processed_corners}")
        
        session_dir = os.path.join(UPLOAD_DIR, session_id)
        if not os.path.exists(session_dir):
            return jsonify({'error': 'Session not found'}), 404
        
        # ============================================
        # 2. Cargar metadata del preview
        # ============================================
        metadata_path = os.path.join(session_dir, 'preview.jpg_metadata.json')
        if os.path.exists(metadata_path):
            with open(metadata_path, 'r') as f:
                metadata = json.load(f)
            
            preview_width = metadata.get('preview_width', 800)
            preview_height = metadata.get('preview_height', 450)
            print(f"[DEBUG] Metadata cargada: preview={preview_width}x{preview_height}")
        else:
            preview_width = 800
            preview_height = 450
            print(f"[WARNING] No metadata found, usando valores por defecto")
        
        # ============================================
        # 3. Encontrar el archivo de video
        # ============================================
        video_files = [f for f in os.listdir(session_dir) 
                      if f.lower().endswith(('.mp4', '.avi', '.mov', '.mkv'))]
        
        if not video_files:
            return jsonify({'error': 'No video file found in session'}), 404
        
        video_filename = video_files[0]
        video_path = os.path.join(session_dir, video_filename)
        print(f"[DEBUG] Video encontrado: {video_path}")
        
        # ============================================
        # 4. Obtener dimensiones del video
        # ============================================
        cap = cv2.VideoCapture(video_path)
        frame_width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        frame_height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        cap.release()
        
        print(f"[DEBUG] Dimensiones del video: {frame_width}x{frame_height}")
        print(f"[DEBUG] Dimensiones del preview: {preview_width}x{preview_height}")
        
        # ============================================
        # 5. ESCALAR COORDENADAS (PREVIEW → VIDEO)
        # ============================================
        def scale_coordinates(x, y):
            """Escalar coordenadas del preview al video original"""
            # Calcular factores de escalado
            scale_x = frame_width / preview_width
            scale_y = frame_height / preview_height
            
            print(f"[DEBUG] Escalando: ({x}, {y}) con factores: scale_x={scale_x:.3f}, scale_y={scale_y:.3f}")
            
            # Aplicar escalado
            scaled_x = int(x * scale_x)
            scaled_y = int(y * scale_y)
            
            # Asegurar que estén dentro de los límites
            scaled_x = max(0, min(scaled_x, frame_width - 1))
            scaled_y = max(0, min(scaled_y, frame_height - 1))
            
            print(f"[DEBUG] Resultado escalado: ({scaled_x}, {scaled_y})")
            
            return scaled_x, scaled_y
        
        # Escalar todas las esquinas
        scaled_corners = []
        preview_points = []

        for corner in processed_corners:
            # NO escalar - usar directamente
            scaled_x = int(corner['x'])
            scaled_y = int(corner['y'])
            
            # Solo verificar límites
            scaled_x = max(0, min(scaled_x, frame_width - 1))
            scaled_y = max(0, min(scaled_y, frame_height - 1))
            
            scaled_corners.append([scaled_x, scaled_y])
            preview_points.append([corner['x'], corner['y']])

        print(f"[DEBUG] SIN ESCALADO - Usando coordenadas directas del frontend")
        print(f"  Preview points: {preview_points}")
        print(f"  Video points: {scaled_corners}")
        print(f"  Frame dimensions: {frame_width}x{frame_height}")
        
        print(f"\n[DEBUG] Resumen de escalado:")
        print(f"  Preview points: {preview_points}")
        print(f"  Scaled points: {scaled_corners}")
        print(f"  Scale factors: x={frame_width/preview_width:.3f}, y={frame_height/preview_height:.3f}")
        
        # ============================================
        # 6. Guardar corners.json (para referencia)
        # ============================================
        corners_data = {
            'session_id': session_id,
            'video_filename': video_filename,
            'video_path': video_path,
            'preview_corners': preview_points,
            'video_corners': scaled_corners,
            'frame_dimensions': {
                'width': frame_width,
                'height': frame_height
            },
            'preview_dimensions': {
                'width': preview_width,
                'height': preview_height
            },
            'scaling_factors': {
                'scale_x': frame_width / preview_width,
                'scale_y': frame_height / preview_height
            },
            'timestamp': datetime.now().isoformat()
        }
        
        corners_path = os.path.join(session_dir, 'corners.json')
        with open(corners_path, 'w') as f:
            json.dump(corners_data, f, indent=2)
        print(f"[DEBUG] corners.json guardado en: {corners_path}")
        
        # ============================================
        # 7. Crear court_config.json PARA EL BALL TRACKER
        # FORMATO ESPECÍFICO: lista de diccionarios {'x': valor, 'y': valor}
        # ============================================
        # Formatear para ball_tracker.py
        court_config_points = []
        for corner in scaled_corners:
            court_config_points.append({
                "x": float(corner[0]),  # IMPORTANTE: float, no int
                "y": float(corner[1])
            })
        
        court_config = {
            "session_id": session_id,
            "video_path": video_path,
            "frame_width": frame_width,
            "frame_height": frame_height,
            "points": court_config_points,  # FORMATO CORRECTO para ball_tracker.py
            "preview_points": preview_points,
            "timestamp": datetime.now().isoformat()
        }
        
        court_config_path = os.path.join(session_dir, "court_config.json")
        with open(court_config_path, 'w') as f:
            json.dump(court_config, f, indent=2)
        print(f"[DEBUG] court_config.json guardado en: {court_config_path}")
        print(f"[DEBUG] Contenido de court_config.json:")
        print(json.dumps(court_config, indent=2))
        
        # ============================================
        # 8. Crear directorio de resultados
        # ============================================
        results_dir = os.path.join(RESULTS_DIR, session_id)
        os.makedirs(results_dir, exist_ok=True)
        print(f"[DEBUG] Directorio de resultados: {results_dir}")
        
        # ============================================
        # 9. INICIAR EL BALL TRACKER
        # ============================================
        print(f"[DEBUG] Iniciando ball tracker en segundo plano...")
        run_ball_tracker_in_background(session_id, video_path, court_config_path, results_dir)
        
        print(f"[MARK_CORNERS] Proceso completado exitosamente")
        print(f"{'='*60}\n")
        
        return jsonify({
            'success': True,
            'message': 'Corners saved successfully. Ball tracking started in background.',
            'session_id': session_id,
            'corners_file': corners_path,
            'court_config': court_config_path,
            'processing_started': True,
            'debug_info': {
                'preview_size': f'{preview_width}x{preview_height}',
                'video_size': f'{frame_width}x{frame_height}',
                'scale_x': frame_width / preview_width,
                'scale_y': frame_height / preview_height,
                'preview_points': preview_points,
                'scaled_points': scaled_corners
            }
        })
        
    except Exception as e:
        print(f"[ERROR] mark_corners failed: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e), 'traceback': traceback.format_exc()}), 500

@app.route('/api/session/<session_id>/process', methods=['POST', 'OPTIONS'])
def process_video(session_id):
    if request.method == 'OPTIONS':
        response = jsonify({'status': 'ok'})
        response.headers.add('Access-Control-Allow-Origin', 'http://localhost:5173')
        response.headers.add('Access-Control-Allow-Methods', 'POST, OPTIONS')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type')
        return response
    
    try:
        print(f"[PROCESS] Verificando estado del procesamiento para sesión: {session_id}")
        
        session_dir = os.path.join(UPLOAD_DIR, session_id)
        
        # ============================================
        # 1. VERIFICAR SI YA HAY VIDEO PROCESADO
        # ============================================
        # Buscar videos procesados (_tracked)
        tracked_videos = [f for f in os.listdir(session_dir) 
                         if '_tracked.mp4' in f] if os.path.exists(session_dir) else []
        
        if tracked_videos:
            video_name = tracked_videos[0]
            print(f"[PROCESS] Video ya procesado encontrado: {video_name}")
            return jsonify({
                'success': True,
                'message': 'Video already processed',
                'result_url': f'/api/session/{session_id}/processed-video',
                'status': 'completed'
            })
        
        # ============================================
        # 2. VERIFICAR SI YA SE ESTÁ PROCESANDO
        # ============================================
        results_dir = os.path.join(RESULTS_DIR, session_id)
        status_file = os.path.join(results_dir, "processing_status.json")
        
        if os.path.exists(status_file):
            with open(status_file, 'r') as f:
                status = json.load(f)
            
            if status.get('completed', False):
                if status.get('success', False):
                    return jsonify({
                        'success': True,
                        'message': 'Processing completed successfully',
                        'status': 'completed'
                    })
                else:
                    return jsonify({
                        'success': False,
                        'error': 'Processing failed previously',
                        'status': 'failed'
                    }), 500
        
        # ============================================
        # 3. INICIAR NUEVO PROCESAMIENTO
        # ============================================
        court_config_path = os.path.join(session_dir, 'court_config.json')
        
        if not os.path.exists(court_config_path):
            return jsonify({'error': 'Court configuration not found'}), 404
        
        # BUSCAR SOLO VIDEO ORIGINAL (NO procesado)
        video_files = [f for f in os.listdir(session_dir) 
                      if f.lower().endswith(('.mp4', '.avi', '.mov', '.mkv')) 
                      and not '_tracked' in f]
        
        if not video_files:
            return jsonify({'error': 'Original video file not found'}), 404
        
        video_path = os.path.join(session_dir, video_files[0])
        
        # VERIFICAR DOBLE QUE NO ES UN VIDEO PROCESADO
        if '_tracked' in video_path:
            print(f"[ERROR] Intento de procesar video ya procesado: {video_path}")
            return jsonify({
                'success': True,
                'message': 'Video already processed',
                'result_url': f'/api/session/{session_id}/processed-video'
            })
        
        print(f"[PROCESS] Iniciando procesamiento para: {video_path}")
        
        # Crear directorio de resultados
        results_dir = os.path.join(RESULTS_DIR, session_id)
        os.makedirs(results_dir, exist_ok=True)
        
        # Ejecutar ball tracker
        success = run_real_ball_tracker(session_id, video_path, court_config_path, results_dir)
        
        if success:
            return jsonify({
                'success': True,
                'message': 'Processing completed',
                'result_url': f'/api/session/{session_id}/processed-video'
            })
        else:
            return jsonify({
                'success': False,
                'error': 'Processing failed'
            }), 500
            
    except Exception as e:
        print(f"[ERROR] process_video failed: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

@app.route('/api/results/<session_id>/video')
def get_result_video(session_id):
    results_dir = os.path.join(RESULTS_DIR, session_id)
    video_path = os.path.join(results_dir, 'output_tracked.mp4')
    
    if os.path.exists(video_path):
        return send_from_directory(results_dir, 'output_tracked.mp4')
    else:
        return jsonify({'error': 'Result video not found'}), 404

@app.route('/api/session/<session_id>/status')
def get_session_status(session_id):
    session_dir = os.path.join(UPLOAD_DIR, session_id)
    results_dir = os.path.join(RESULTS_DIR, session_id)
    
    video_files = [f for f in os.listdir(session_dir) 
                  if f.lower().endswith(('.mp4', '.avi', '.mov', '.mkv'))] if os.path.exists(session_dir) else []
    
    # Verificar si hay video procesado
    processed_videos = [f for f in os.listdir(session_dir) 
                       if '_tracked.mp4' in f] if os.path.exists(session_dir) else []
    
    # Verificar estado del procesamiento desde JSON
    processing_completed = False
    processing_success = False
    
    json_path = os.path.join(session_dir, "tracking_results.json")
    if os.path.exists(json_path):
        with open(json_path, 'r') as f:
            status_data = json.load(f)
            processing_completed = True  # Si existe JSON, el procesamiento se completó
            processing_success = status_data.get('success', False)
    
    status = {
        'uploaded': len(video_files) > 0,
        'corners_marked': os.path.exists(os.path.join(session_dir, 'corners.json')) if os.path.exists(session_dir) else False,
        'processing_completed': processing_completed,
        'processing_success': processing_success,
        'processed': len(processed_videos) > 0,
        'processed_video_url': f'/api/session/{session_id}/processed-video' if len(processed_videos) > 0 else None,
        'bounce_count': status_data.get('statistics', {}).get('bounce_count', 0) if os.path.exists(json_path) else 0
    }
    
    return jsonify(status)

@app.route('/api/session/<session_id>/processed-video')
def get_processed_video(session_id):
    """Sirve el video procesado desde el directorio de uploads"""
    session_dir = os.path.join(UPLOAD_DIR, session_id)
    
    if not os.path.exists(session_dir):
        return jsonify({'error': 'Session not found'}), 404
    
    # Buscar cualquier video con "_tracked"
    tracked_videos = [f for f in os.listdir(session_dir) 
                     if '_tracked.mp4' in f]
    
    if not tracked_videos:
        # Intentar con nombre específico
        video_files = [f for f in os.listdir(session_dir) 
                      if f.lower().endswith(('.mp4', '.avi', '.mov', '.mkv')) 
                      and not '_tracked' in f]
        
        if video_files:
            # Construir nombre del video procesado
            video_name = video_files[0]
            base_name = os.path.splitext(video_name)[0]
            tracked_videos = [f"{base_name}_tracked.mp4"]
    
    if tracked_videos:
        video_name = tracked_videos[0]
        print(f"[DEBUG] Sirviendo video procesado: {video_name}")
        return send_from_directory(session_dir, video_name)
    else:
        return jsonify({'error': 'Processed video not found'}), 404

if __name__ == '__main__':
    print(f"\n{'='*60}")
    print("TENNIS BALL TRACKER BACKEND")
    print(f"Upload directory: {os.path.abspath(UPLOAD_DIR)}")
    print(f"Results directory: {os.path.abspath(RESULTS_DIR)}")
    print(f"Server running on: http://localhost:5001")
    print(f"{'='*60}\n")
    app.run(debug=True, port=5001, host='0.0.0.0')