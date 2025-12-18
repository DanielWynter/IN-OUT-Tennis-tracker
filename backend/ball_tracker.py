import cv2
import numpy as np
from ultralytics import YOLO
from typing import List, Tuple, Dict, Optional
import os
import json
from collections import deque
import torch.serialization
from ultralytics.nn.tasks import DetectionModel
import subprocess  # ← NUEVO IMPORT
import atexit     # ← NUEVO IMPORT

torch.serialization.add_safe_globals([DetectionModel])
# =============================

# Global variables should be avoided in functions
# kalman_miss_count and MAX_KALMAN_MISSES moved inside the function

def interpolate_missing_positions(
    positions: List[Tuple[Optional[float], Optional[float]]],
    max_gap: int = 3
) -> List[Tuple[Optional[float], Optional[float]]]:
    """
    Interpolate missing ball coordinates for gaps of max_gap frames or fewer.
    
    Args:
        positions: List of (x, y) positions, where None values indicate missing detections
        max_gap: Maximum number of consecutive missing frames to interpolate
    
    Returns:
        List of positions with interpolated values filled in for small gaps
    """
    if not positions:
        return positions
    
    interpolated = positions.copy()
    
    i = 0
    while i < len(interpolated):
        # Find start of a gap (None value)
        if interpolated[i][0] is None or interpolated[i][1] is None:
            gap_start = i
            
            # Find end of the gap
            gap_end = i
            while gap_end < len(interpolated) and (
                interpolated[gap_end][0] is None or interpolated[gap_end][1] is None
            ):
                gap_end += 1
            
            gap_length = gap_end - gap_start
            
            # Only interpolate if gap is within max_gap frames and we have valid points before and after
            if gap_length <= max_gap:
                # Find valid positions before and after the gap
                before_idx = gap_start - 1
                after_idx = gap_end
                
                # Make sure we have valid points before and after
                if before_idx >= 0 and after_idx < len(interpolated):
                    before_pos = interpolated[before_idx]
                    after_pos = interpolated[after_idx]
                    
                    # Check both are valid (not None)
                    if (before_pos[0] is not None and before_pos[1] is not None and
                        after_pos[0] is not None and after_pos[1] is not None):
                        
                        # Linear interpolation
                        for j in range(gap_start, gap_end):
                            alpha = (j - before_idx) / (after_idx - before_idx)
                            
                            # Interpolate x and y coordinates
                            x = before_pos[0] + alpha * (after_pos[0] - before_pos[0])
                            y = before_pos[1] + alpha * (after_pos[1] - before_pos[1])
                            
                            interpolated[j] = (x, y)
            
            i = gap_end
        else:
            i += 1
    
    return interpolated


def initialize_kalman_filter() -> cv2.KalmanFilter:
    """
    Initialize a Kalman Filter for ball tracking.
    
    State vector: [x, y, vx, vy, ax, ay] - position, velocity, and acceleration in x and y
    Measurement vector: [x, y] - we only observe position
    
    Returns:
        Configured Kalman Filter
    """
    kf = cv2.KalmanFilter(6, 2)  # 6 state variables, 2 measurements
    
    # State transition matrix (A) with constant acceleration model
    dt = 1.0  # Time step (1 frame)
    kf.transitionMatrix = np.array([
        [1, 0, dt, 0, 0.5*dt*dt, 0],      # x = x + vx*dt + 0.5*ax*dt^2
        [0, 1, 0, dt, 0, 0.5*dt*dt],      # y = y + vy*dt + 0.5*ay*dt^2
        [0, 0, 1, 0, dt, 0],              # vx = vx + ax*dt
        [0, 0, 0, 1, 0, dt],              # vy = vy + ay*dt
        [0, 0, 0, 0, 1, 0],               # ax = ax
        [0, 0, 0, 0, 0, 1]                # ay = ay
    ], dtype=np.float32)
    
    # Measurement matrix (H) - we only observe x and y
    kf.measurementMatrix = np.array([
        [1, 0, 0, 0, 0, 0],  # measure x
        [0, 1, 0, 0, 0, 0]   # measure y
    ], dtype=np.float32)
    
    # Process noise covariance (Q) - uncertainty in the model
    kf.processNoiseCov = np.eye(6, dtype=np.float32) * 0.1
    
    # Measurement noise covariance (R) - uncertainty in measurements
    kf.measurementNoiseCov = np.eye(2, dtype=np.float32) * 1.0
    
    # Error covariance (P) - initial uncertainty
    kf.errorCovPost = np.eye(6, dtype=np.float32)
    
    return kf


def load_court_config(config_path: str) -> np.ndarray:
    """
    Load court corner points from court_config.json.
    
    Args:
        config_path: Path to court_config.json file
    
    Returns:
        Numpy array of shape (4, 2) containing the 4 corner points
    """
    if not os.path.exists(config_path):
        raise FileNotFoundError(f"Court config not found at: {config_path}")
    
    with open(config_path, 'r') as f:
        config = json.load(f)
    
    # Extract points from config
    points = []
    for point in config['points']:
        points.append([point['x'], point['y']])
    
    # Convert to numpy array with shape (4, 2)
    court_polygon = np.array(points, dtype=np.float32)
    
    return court_polygon


def calculate_trajectory_curvature(y_values: List[float]) -> float:
    """
    Calculate the curvature of a trajectory to help detect bounces.
    
    Args:
        y_values: List of y-coordinate values
    
    Returns:
        Curvature measure (higher values indicate sharper turns)
    """
    if len(y_values) < 3:
        return 0.0
    
    # Simple curvature calculation using second derivative approximation
    if len(y_values) >= 5:
        # Use central difference for smoother estimation
        curvature = abs(2 * y_values[2] - y_values[0] - y_values[4]) / 4.0
    else:
        curvature = abs(2 * y_values[1] - y_values[0] - y_values[2])
    
    return curvature


def track_tennis_ball(
    video_path: str,
    court_config_path: Optional[str] = None,
    model_name: str = "yolov8n.pt",
    confidence_threshold: float = 0.12,
    bounce_curvature_threshold: float = 3.0,
    min_trajectory_length: int = 5
) -> Dict:
    """
    Track a tennis ball in a video using ultralytics YOLO and detect bounce points.
    
    Args:
        video_path: Path to the video file
        court_config_path: Path to court_config.json file (default: same directory as video)
        model_name: YOLO model to use (default: yolov8n.pt)
        confidence_threshold: Minimum confidence for detections
        bounce_curvature_threshold: Minimum curvature to detect a bounce
        min_trajectory_length: Minimum trajectory points needed for bounce detection
    
    Returns:
        Dictionary containing:
            - positions: List of (x, y) positions
            - bounce_points: List of bounce point indices and positions
            - frame_count: Total number of frames processed
    """
    
    if not os.path.exists(video_path):
        raise FileNotFoundError(f"Video not found at: {video_path}")
    
    # Initialize YOLO model
    print(f"Loading YOLO model: {model_name}")
    model = YOLO(model_name)
    
    # Open video
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise ValueError(f"Could not open video: {video_path}")
    
    # Get video properties
    fps = int(cap.get(cv2.CAP_PROP_FPS))
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    
    print(f"Video properties: {width}x{height} @ {fps} FPS (Total: {total_frames} frames)")
    
    # Load court configuration
    if court_config_path is None:
        # Default to court_config.json in the same directory as video
        video_dir = os.path.dirname(video_path)
        court_config_path = os.path.join(video_dir, "court_config.json")
    
    court_polygon = None
    if os.path.exists(court_config_path):
        try:
            court_polygon = load_court_config(court_config_path)
            print(f"Loaded court configuration from: {court_config_path}")
        except Exception as e:
            print(f"Warning: Could not load court config: {e}. Bounce IN/OUT detection disabled.")
    else:
        print(f"Warning: Court config not found at {court_config_path}. Bounce IN/OUT detection disabled.")
    
    # Initialize Kalman Filter
    kf = initialize_kalman_filter()
    kf_initialized = False
    last_valid_position = None
    
    # Kalman miss tracking (local to function)
    kalman_miss_count = 0
    MAX_KALMAN_MISSES = 5  # Increased for more robustness
    
    # Storage for ball positions
    positions: List[Tuple[Optional[float], Optional[float]]] = []
    bounce_points: List[Dict] = []
    
    # Tracking state
    trajectory_buffer = deque(maxlen=10)  # Buffer for recent positions
    frame_idx = 0
    last_bounce_frame = -1
    cooldown_frames = fps // 2  # Half second cooldown
    
    # Overlay state
    bounce_overlay_frames = []
    last_bounce_status = None
    
    # Create output video writer
    output_path = os.path.splitext(video_path)[0] + '_tracked.mp4'
    # CAMBIA A:
    # Usar codec más compatible
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')  # o 'avc1'
    # Asegurar FPS mínimo
    if fps <= 0 or fps > 120:
        fps = 30  # Valor por defecto seguro
        
    print(f"[VIDEO] Creating output: {output_path}")
    print(f"[VIDEO] Settings: {width}x{height} @ {fps} FPS, codec: mp4v")

    out = cv2.VideoWriter(output_path, fourcc, fps, (width, height))

    # Verificar que se abrió correctamente
    if not out.isOpened():
        print(f"[ERROR] Failed to create VideoWriter!")
        print(f"[INFO] Trying alternative codecs...")
        
        # Intentar con diferentes codecs
        codecs_to_try = ['mp4v', 'avc1', 'H264', 'X264', 'MJPG']
        for codec in codecs_to_try:
            print(f"[INFO] Trying codec: {codec}")
            fourcc = cv2.VideoWriter_fourcc(*codec)
            out = cv2.VideoWriter(output_path, fourcc, fps, (width, height))
            if out.isOpened():
                print(f"[SUCCESS] VideoWriter created with codec: {codec}")
                break
        
        if not out.isOpened():
            raise RuntimeError(f"Could not create VideoWriter with any codec")
    
    print("Processing video frames...")
    
    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break
            
            # Run YOLO prediction
            results = model.predict(frame, conf=confidence_threshold, iou=0.5, verbose=False)
            
            # Find tennis ball in detections
            ball_center = None
            ball_confidence = 0.0
            candidate_detections = []
            
            for result in results:
                if result.boxes is not None:
                    boxes = result.boxes.cpu().numpy()
                    for box in boxes:
                        class_id = int(box.cls[0])
                        conf = float(box.conf[0])
                        
                        # Look for tennis balls (class 32 in COCO dataset)
                        if class_id == 32:  # sports ball class
                            x1, y1, x2, y2 = box.xyxy[0]
                            center = (float((x1 + x2) / 2), float((y1 + y2) / 2))
                            
                            # Apply court boundary penalty if available
                            if court_polygon is not None:
                                # Convert to integer for pointPolygonTest
                                center_int = (int(center[0]), int(center[1]))
                                inside = cv2.pointPolygonTest(court_polygon, center_int, False) >= 0
                                if not inside:
                                    conf *= 0.8  # Reduced penalty for more flexibility
                            
                            candidate_detections.append((center, conf))
            
            # Apply continuity bias
            if candidate_detections:
                if last_valid_position is not None:
                    best_candidate = None
                    best_score = -1
                    
                    for center, conf in candidate_detections:
                        # Calculate distance from last valid position
                        dist = np.sqrt((center[0] - last_valid_position[0])**2 + 
                                     (center[1] - last_valid_position[1])**2)
                        
                        # More flexible distance threshold
                        max_reasonable_jump = min(width, height) * 0.1  # 10% of frame dimension
                        
                        # Score combines confidence and proximity
                        if dist < max_reasonable_jump:
                            proximity_score = 1.0 - (dist / max_reasonable_jump)
                            score = conf * 0.6 + proximity_score * 0.4
                        else:
                            score = conf * 0.3  # Lower score for large jumps
                        
                        if score > best_score:
                            best_score = score
                            best_candidate = (center, conf)
                    
                    if best_candidate and best_score > 0.1:  # Minimum score threshold
                        ball_center, ball_confidence = best_candidate
                else:
                    # No previous position, use highest confidence detection
                    ball_center, ball_confidence = max(candidate_detections, key=lambda x: x[1])
            
            # Use Kalman Filter prediction if no detection
            if ball_center is None and kf_initialized:
                # Predict next position
                prediction = kf.predict()
                predicted_x = float(prediction[0])
                predicted_y = float(prediction[1])
                
                # Check if prediction is reasonable
                if last_valid_position is not None:
                    dist = np.sqrt((predicted_x - last_valid_position[0])**2 + 
                                 (predicted_y - last_valid_position[1])**2)
                    max_prediction_jump = min(width, height) * 0.15  # 15% of frame
                    
                    if dist < max_prediction_jump:
                        ball_center = (predicted_x, predicted_y)
                        kalman_miss_count += 1
                        print(f"Frame {frame_idx}: Using Kalman prediction (miss count: {kalman_miss_count})")
                    else:
                        # Unreasonable prediction, don't use it
                        kalman_miss_count += 2  # Penalize more for bad prediction
                        print(f"Frame {frame_idx}: Rejected unreasonable Kalman prediction")
                else:
                    ball_center = (predicted_x, predicted_y)
            
            # Update Kalman Filter
            if ball_center is not None:
                x, y = ball_center
                
                if ball_confidence > 0:  # Real detection
                    if not kf_initialized:
                        # Initialize Kalman Filter
                        kf.statePre = np.array([x, y, 0, 0, 0, 0], dtype=np.float32)
                        kf.statePost = np.array([x, y, 0, 0, 0, 0], dtype=np.float32)
                        kf_initialized = True
                        last_valid_position = (x, y)
                        kalman_miss_count = 0
                    else:
                        # Update with measurement
                        kf.predict()
                        measurement = np.array([[x], [y]], dtype=np.float32)
                        kf.correct(measurement)
                        last_valid_position = (x, y)
                        kalman_miss_count = 0
                elif kf_initialized:
                    # Kalman prediction, update state
                    kf.predict()
                    # We don't correct since there's no measurement
                
                # Store position
                positions.append((x, y))
                trajectory_buffer.append((x, y))
                
                # Draw ball position
                if ball_confidence > 0:
                    circle_color = (0, 255, 0)  # Green for detections
                    label = f"Ball ({ball_confidence:.2f})"
                else:
                    circle_color = (255, 165, 0)  # Orange for predictions
                    label = "Kalman"
                
                cv2.circle(frame, (int(x), int(y)), 8, circle_color, 2)
                cv2.putText(
                    frame,
                    label,
                    (int(x) + 15, int(y) - 15),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.5,
                    circle_color,
                    2
                )
                
                # Bounce detection using trajectory analysis
                if len(trajectory_buffer) >= min_trajectory_length:
                    y_values = [pos[1] for pos in trajectory_buffer]
                    
                    # Calculate trajectory curvature
                    curvature = calculate_trajectory_curvature(y_values)
                    
                    # Detect bounce based on curvature and cooldown
                    if (curvature > bounce_curvature_threshold and 
                        (frame_idx - last_bounce_frame) > cooldown_frames):
                        
                        # Use the middle point of the buffer as bounce location
                        bounce_idx = len(trajectory_buffer) // 2
                        bounce_x, bounce_y = list(trajectory_buffer)[bounce_idx]
                        
                        # Check if bounce is inside court
                        is_inside = None
                        if court_polygon is not None:
                            result = cv2.pointPolygonTest(court_polygon, (bounce_x, bounce_y), False)
                            is_inside = result >= 0
                        
                        # Record bounce
                        bounce_info = {
                            'frame': frame_idx - (len(trajectory_buffer) - bounce_idx),
                            'position': (bounce_x, bounce_y),
                            'curvature': curvature,
                            'in_court': is_inside
                        }
                        bounce_points.append(bounce_info)
                        last_bounce_frame = frame_idx
                        
                        status = "IN" if is_inside else "OUT" if is_inside is not None else "UNKNOWN"
                        last_bounce_status = status
                        
                        # Add to overlay
                        bounce_overlay_frames.append((frame_idx, (bounce_x, bounce_y), status))
                        
                        print(f"Bounce detected at Frame {frame_idx}, Curvature: {curvature:.2f}, Status: {status}")
            else:
                # No ball detected or predicted
                positions.append((None, None))
                if kf_initialized and kalman_miss_count >= MAX_KALMAN_MISSES:
                    print(f"Frame {frame_idx}: Lost track of ball")
                    # Consider reinitializing Kalman if tracking is lost for too long
                    if kalman_miss_count >= MAX_KALMAN_MISSES * 2:
                        kf_initialized = False
                        last_valid_position = None
                        trajectory_buffer.clear()
            
            # Draw court polygon
            if court_polygon is not None:
                cv2.polylines(frame, [court_polygon.astype(np.int32)], True, (255, 255, 0), 2)
            
            # Draw bounce overlays
            overlays_to_remove = []
            for bounce_frame, bounce_pos, bounce_status in bounce_overlay_frames:
                if frame_idx - bounce_frame <= 30:
                    bx, by = bounce_pos
                    if bounce_status == "IN":
                        bounce_color = (0, 255, 0)  # Green
                    elif bounce_status == "OUT":
                        bounce_color = (0, 0, 255)  # Red
                    else:
                        bounce_color = (255, 255, 0)  # Yellow for unknown
                    
                    # Draw bounce marker
                    cv2.circle(frame, (int(bx), int(by)), 25, bounce_color, 3)
                    cv2.putText(
                        frame,
                        bounce_status,
                        (int(bx) - 15, int(by) - 30),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.8,
                        bounce_color,
                        2
                    )
                else:
                    overlays_to_remove.append((bounce_frame, bounce_pos, bounce_status))
            
            for overlay in overlays_to_remove:
                bounce_overlay_frames.remove(overlay)
            
            # Draw position trail
            valid_positions = [(i, pos) for i, pos in enumerate(positions[-50:]) 
                             if pos[0] is not None and pos[1] is not None]
            
            for i in range(1, len(valid_positions)):
                idx1, pos1 = valid_positions[i-1]
                idx2, pos2 = valid_positions[i]
                
                # Calculate alpha based on age (fade out older trails)
                alpha = 1.0 - (i / len(valid_positions))
                
                pt1 = (int(pos1[0]), int(pos1[1]))
                pt2 = (int(pos2[0]), int(pos2[1]))
                
                color = (int(255 * alpha), int(100 * alpha), int(100 * alpha))
                cv2.line(frame, pt1, pt2, color, 2)
            
            # Display statistics
            stats = [
                f"Frame: {frame_idx}/{total_frames}",
                f"Bounces: {len(bounce_points)}",
                f"Last: {last_bounce_status if last_bounce_status else 'N/A'}",
                f"Tracking: {'Active' if ball_center else 'Lost'}",
                f"Kalman Misses: {kalman_miss_count}"
            ]
            
            for i, stat in enumerate(stats):
                cv2.putText(
                    frame,
                    stat,
                    (10, 30 + i * 25),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (255, 255, 255),
                    2
                )
            
            # Write frame
            out.write(frame)
            
            frame_idx += 1
            
            # Progress indicator
            if frame_idx % 100 == 0:
                percent_complete = (frame_idx / total_frames) * 100
                print(f"Progress: {percent_complete:.1f}% ({frame_idx}/{total_frames})")
    
    except Exception as e:
        print(f"Error during processing: {e}")
        import traceback
        traceback.print_exc()
    
    finally:
        # Cleanup - IMPORTANTE: Cerrar en orden correcto
        print("[VIDEO] Cleaning up resources...")
        
        if 'cap' in locals() and cap is not None:
            cap.release()
            print("[VIDEO] VideoCapture released")
        
        if 'out' in locals() and out is not None:
            out.release()  # Esto es CRÍTICO
            print("[VIDEO] VideoWriter released")
        
        cv2.destroyAllWindows()
        
        # Verificar que el archivo se guardó
        if os.path.exists(output_path):
            file_size = os.path.getsize(output_path)
            print(f"[SUCCESS] Video saved: {output_path} ({file_size} bytes)")
            
            # Verificar si el video es válido
            try:
                test_cap = cv2.VideoCapture(output_path)
                test_frames = int(test_cap.get(cv2.CAP_PROP_FRAME_COUNT))
                test_cap.release()
                
                if test_frames > 0:
                    print(f"[VERIFICATION] Video has {test_frames} frames")
                else:
                    print(f"[WARNING] Video might be incomplete!")
                    
                    # Intentar reparar con ffmpeg
                    repair_video(output_path)
                    
            except Exception as e:
                print(f"[WARNING] Could not verify video: {e}")
        else:
            print(f"[ERROR] Video file was not created!")
    
    # Final interpolation
    print("\nApplying final interpolation...")
    positions_interpolated = interpolate_missing_positions(positions, max_gap=3)
    
    # Statistics
    original_valid = sum(1 for p in positions if p[0] is not None)
    interpolated_valid = sum(1 for p in positions_interpolated if p[0] is not None)
    interpolated_frames = interpolated_valid - original_valid
    
    print(f"\n=== Tracking Results ===")
    print(f"Total frames processed: {frame_idx}")
    print(f"Valid detections: {original_valid}")
    print(f"Interpolated frames: {interpolated_frames}")
    print(f"Final tracked frames: {interpolated_valid}")
    print(f"Bounce points detected: {len(bounce_points)}")
    print(f"Output video: {output_path}")
    
    return {
        'positions': positions_interpolated,
        'bounce_points': bounce_points,
        'frame_count': frame_idx,
        'output_video': output_path,
        'statistics': {
            'original_detections': original_valid,
            'interpolated_frames': interpolated_frames,
            'final_tracked': interpolated_valid,
            'bounce_count': len(bounce_points)
        }
    }

def repair_video(video_path):
    """Repara un video MP4 usando ffmpeg si es necesario"""
    try:
        if not os.path.exists(video_path):
            print(f"[REPAIR] Video not found: {video_path}")
            return False
        
        backup_path = video_path + '.bak'
        
        # Hacer backup
        import shutil
        shutil.copy2(video_path, backup_path)
        print(f"[REPAIR] Backup created: {backup_path}")
        
        # Comando para reparar el video (mover moov atom al inicio)
        repaired_path = video_path.replace('.mp4', '_repaired.mp4')
        
        # Verificar si ffmpeg está disponible
        try:
            subprocess.run(['ffmpeg', '-version'], capture_output=True, check=True)
            has_ffmpeg = True
        except:
            has_ffmpeg = False
            print("[REPAIR] ffmpeg not available, using manual repair")
        
        if has_ffmpeg:
            # Usar ffmpeg para reparar
            cmd = [
                'ffmpeg', '-i', backup_path,
                '-c', 'copy',
                '-movflags', 'faststart',
                repaired_path,
                '-y'  # Sobreescribir si existe
            ]
            
            print(f"[REPAIR] Running: {' '.join(cmd)}")
            result = subprocess.run(cmd, capture_output=True, text=True)
            
            if result.returncode == 0 and os.path.exists(repaired_path):
                # Reemplazar el archivo original
                os.remove(video_path)
                shutil.move(repaired_path, video_path)
                print(f"[REPAIR] Video repaired successfully!")
                
                # Verificar el archivo reparado
                new_size = os.path.getsize(video_path)
                print(f"[REPAIR] New file size: {new_size} bytes")
                return True
            else:
                print(f"[REPAIR] ffmpeg failed: {result.stderr}")
                # Restaurar backup
                if os.path.exists(backup_path):
                    shutil.copy2(backup_path, video_path)
                return False
        else:
            # Método alternativo: intentar reescribir con OpenCV
            print("[REPAIR] Attempting OpenCV rewrite...")
            cap = cv2.VideoCapture(backup_path)
            if not cap.isOpened():
                print("[REPAIR] Cannot open backup for rewriting")
                return False
            
            # Obtener propiedades del video original
            fps = int(cap.get(cv2.CAP_PROP_FPS))
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            
            # Crear nuevo VideoWriter
            fourcc = cv2.VideoWriter_fourcc(*'mp4v')
            new_writer = cv2.VideoWriter(repaired_path, fourcc, fps, (width, height))
            
            frame_count = 0
            while True:
                ret, frame = cap.read()
                if not ret:
                    break
                
                new_writer.write(frame)
                frame_count += 1
            
            cap.release()
            new_writer.release()
            
            if frame_count > 0:
                os.remove(video_path)
                shutil.move(repaired_path, video_path)
                print(f"[REPAIR] Rewritten {frame_count} frames")
                return True
            else:
                return False
                
    except Exception as e:
        print(f"[REPAIR] Error during repair: {e}")
        return False

if __name__ == "__main__":
    import sys
    
    # Verificar si se pasaron argumentos desde el backend
    if len(sys.argv) >= 3:
        # El backend pasa: video_path y court_config_path
        video_path = sys.argv[1]
        court_config_path = sys.argv[2]
        
        print(f"\n{'='*60}")
        print(f"BALL TRACKER - Modo backend")
        print(f"Video: {video_path}")
        print(f"Court config: {court_config_path}")
        print(f"{'='*60}\n")
        
        try:
            results = track_tennis_ball(video_path, court_config_path)
            
            # Guardar resultados en JSON
            results_json = {
                'success': True,
                'output_video': results['output_video'],
                'bounce_points': results['bounce_points'],
                'statistics': results['statistics'],
                'frame_count': results['frame_count']
            }
            
            # Guardar resultados en archivo
            output_dir = os.path.dirname(results['output_video'])
            results_file = os.path.join(output_dir, "tracking_results.json")
            with open(results_file, 'w') as f:
                json.dump(results_json, f, indent=2)
            
            print(f"\n✅ Procesamiento completado exitosamente")
            print(f"📁 Video de salida: {results['output_video']}")
            print(f"📊 Resultados guardados en: {results_file}")
            
        except Exception as e:
            print(f"\n❌ Error en el procesamiento: {e}")
            import traceback
            traceback.print_exc()
            sys.exit(1)
    
    else:
        # Modo manual (para pruebas desde terminal)
        print("\n🔧 Modo manual - Usando rutas por defecto")
        
        video_path = "/Users/danieledenwynter/Documents/Hawkeye/match.mp4"
        
        # Check for alternative video file
        alt_path = "/Users/danieledenwynter/Documents/Hawkeye/video.mp4"
        if os.path.exists(alt_path):
            video_path = alt_path
            print(f"Using video file: {video_path}")
        elif not os.path.exists(video_path):
            print(f"Error: Video file not found at {video_path}")
            exit(1)
        
        # Modo manual - sin court_config_path
        try:
            results = track_tennis_ball(video_path)
            
            # Print bounce points summary
            print("\n=== Bounce Points Summary ===")
            for i, bounce in enumerate(results['bounce_points'], 1):
                status = bounce.get('in_court')
                status_str = "IN" if status is True else "OUT" if status is False else "UNKNOWN"
                print(f"Bounce {i}: Frame {bounce['frame']}, "
                      f"Position ({bounce['position'][0]:.1f}, {bounce['position'][1]:.1f}), "
                      f"Curvature: {bounce.get('curvature', 0):.2f}, "
                      f"Status: {status_str}")
            
        except Exception as e:
            print(f"Error in main execution: {e}")
            import traceback
            traceback.print_exc()