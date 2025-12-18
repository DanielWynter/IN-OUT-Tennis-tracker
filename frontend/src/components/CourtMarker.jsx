import React, { useState, useRef, useEffect } from 'react';
import { 
  Box, 
  Button, 
  Typography, 
  Paper, 
  CircularProgress,
  Alert,
  Tooltip
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import InfoIcon from '@mui/icons-material/Info';
import api from '../services/api';

const CourtMarker = ({ sessionId, onCornersMarked, onBack }) => {
  const [corners, setCorners] = useState([]);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [originalVideoSize, setOriginalVideoSize] = useState({ width: 0, height: 0 });
  const [isProcessing, setIsProcessing] = useState(false);
  const [scalingInfo, setScalingInfo] = useState(null);
  const [isLoadingMetadata, setIsLoadingMetadata] = useState(true);
  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  const navigate = useNavigate();

  // Cargar metadata del preview para mostrar información de escalado
  useEffect(() => {
    const loadMetadata = async () => {
      try {
        setIsLoadingMetadata(true);
        const response = await api.getPreviewMetadata(sessionId);
        const metadata = response.data;
        
        console.log('Preview metadata loaded:', metadata);
        
        setOriginalVideoSize({
          width: metadata.original_width,
          height: metadata.original_height
        });
        
        setScalingInfo({
          previewWidth: metadata.preview_width,
          previewHeight: metadata.preview_height,
          scaleFactor: metadata.scale_factor
        });
        
        setIsLoadingMetadata(false);
      } catch (error) {
        console.error('Error loading metadata:', error);
        // Valores por defecto si falla
        setOriginalVideoSize({ width: 1920, height: 1080 });
        setScalingInfo({
          previewWidth: 800,
          previewHeight: 450,
          scaleFactor: 0.4167
        });
        setIsLoadingMetadata(false);
      }
    };
    
    if (sessionId) {
      loadMetadata();
    }
  }, [sessionId]);

  // Dibujar la imagen y los puntos
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    const drawImageAndPoints = () => {
      const img = imgRef.current;
      if (!img.complete) return;
      
      // Establecer tamaño del canvas al tamaño real de la imagen
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      setImageSize({ width: img.naturalWidth, height: img.naturalHeight });
      
      // Limpiar canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Dibujar imagen
      ctx.drawImage(img, 0, 0);
      
      // Dibujar puntos existentes
      corners.forEach((point, index) => {
        // Círculo rojo
        ctx.beginPath();
        ctx.arc(point.x, point.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#ff4444';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        // Número blanco
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 18px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((index + 1).toString(), point.x, point.y);
        
        // Coordenadas de texto
        ctx.font = '12px Arial';
        ctx.fillStyle = '#333';
        ctx.textAlign = 'left';
        ctx.fillText(`(${Math.round(point.x)}, ${Math.round(point.y)})`, point.x + 15, point.y - 15);
      });
      
      // Dibujar líneas de conexión en orden
      if (corners.length > 1) {
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        
        for (let i = 1; i < corners.length; i++) {
          ctx.lineTo(corners[i].x, corners[i].y);
        }
        
        // Si hay 4 puntos, cerrar el polígono
        if (corners.length === 4) {
          ctx.lineTo(corners[0].x, corners[0].y);
        }
        
        ctx.strokeStyle = '#00aa00';
        ctx.lineWidth = 3;
        ctx.lineDashOffset = 0;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };
    
    if (imgRef.current.complete) {
      drawImageAndPoints();
    } else {
      imgRef.current.onload = drawImageAndPoints;
    }
  }, [corners]);

  const handleCanvasClick = (e) => {
  if (corners.length >= 4) return;
  
  const canvas = canvasRef.current;
  
  // Obtener coordenadas RELATIVAS AL CANVAS (no al viewport)
  // Esto es CRÍTICO: usar getBoundingClientRect correctamente
  const rect = canvas.getBoundingClientRect();
  
  // Calcular factor de escala REAL entre CSS y tamaño natural
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  
  // Calcular coordenadas en el espacio del canvas
  const x = (e.clientX - rect.left) * scaleX;
  const y = (e.clientY - rect.top) * scaleY;
  
  console.log(`Click: client(${e.clientX}, ${e.clientY}), rect(${rect.left}, ${rect.top}), scaled(${x}, ${y})`);
  console.log(`Canvas size: ${canvas.width}x${canvas.height}, Rect size: ${rect.width}x${rect.height}`);
  console.log(`Scale factors: scaleX=${scaleX}, scaleY=${scaleY}`);
  
  const newCorners = [...corners, { x, y }];
  setCorners(newCorners);
};

  const handleSaveCorners = async () => {
    if (corners.length !== 4) {
      alert('Please mark exactly 4 corners in the correct order');
      return;
    }
  
    setIsProcessing(true);
    try {
      console.log('=== DEBUG: Saving corners ===');
      console.log('Session ID:', sessionId);
      console.log('Corners data to send:', corners);
      console.log('Corners format:', corners.map(c => ({ x: c.x, y: c.y })));
    
      // Mostrar en consola EXACTAMENTE lo que se envía
      const cornersToSend = corners.map(corner => ({
        x: Math.round(corner.x),
        y: Math.round(corner.y)
      }));
    
      console.log('Corners to send (rounded):', cornersToSend);
    
      const response = await api.saveCorners(sessionId, cornersToSend);
      console.log('API Response:', response.data);
    
      if (response.data.success) {
        console.log('Corners saved successfully!');
      
        navigate('/processing');
      
        if (onCornersMarked) {
          onCornersMarked();
        }
      } else {
        alert('Failed to save corners: ' + (response.data.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('=== DEBUG: Error saving corners ===', error);
    
      if (error.response) {
        console.error('Response data:', error.response.data);
        console.error('Response status:', error.response.status);
        alert(`Server error (${error.response.status}): ${JSON.stringify(error.response.data, null, 2)}`);
      } else if (error.request) {
        alert('No response from server. Please check if the backend is running.');
      } else {
        alert(`Error: ${error.message}`);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setCorners([]);
  };

  // Validar que los puntos formen un polígono válido
  const validatePolygon = (points) => {
    if (points.length !== 4) return false;
    
    // Verificar que no haya puntos muy cercanos entre sí
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < 50) {
          alert(`Points ${i + 1} and ${j + 1} are too close together (${Math.round(distance)}px). Please place them further apart.`);
          return false;
        }
      }
    }
    
    return true;
  };

  const cornerOrder = ['Top Left', 'Top Right', 'Bottom Right', 'Bottom Left'];

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto', p: 3 }}>
      <Paper elevation={3} sx={{ p: 4 }}>
        <Typography variant="h4" gutterBottom align="center" color="primary">
          🎾 Mark Court Corners
        </Typography>
        
        <Typography variant="body1" paragraph align="center">
          Click on the FOUR corners of the tennis court in this exact order:
        </Typography>
        
        {/* Indicadores de orden */}
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 4, flexWrap: 'wrap', gap: 2 }}>
          {cornerOrder.map((label, index) => (
            <Box 
              key={index}
              sx={{ 
                p: 2, 
                bgcolor: corners.length > index ? 'primary.main' : 'grey.200',
                color: corners.length > index ? 'white' : 'text.primary',
                borderRadius: 2,
                minWidth: 140,
                textAlign: 'center',
                boxShadow: corners.length > index ? 3 : 1,
                transition: 'all 0.3s ease'
              }}
            >
              <Typography variant="body1" fontWeight="bold">
                {index + 1}. {label}
              </Typography>
              {corners.length > index && (
                <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
                  ✓ Marked
                </Typography>
              )}
            </Box>
          ))}
        </Box>
        
        {/* Información de escalado */}
        {!isLoadingMetadata && scalingInfo && (
          <Alert 
            severity="info" 
            icon={<InfoIcon />}
            sx={{ mb: 3 }}
          >
            <Typography variant="body2">
              <strong>Scale Information:</strong> Preview is {scalingInfo.previewWidth}×{scalingInfo.previewHeight}px 
              (scaled from original {originalVideoSize.width}×{originalVideoSize.height}px video).
              Coordinates will be automatically scaled for accurate court detection.
            </Typography>
          </Alert>
        )}
        
        {/* Área de marcado */}
{/* Área de marcado - SIN ESCALADO CSS */}
<Box sx={{ 
  position: 'relative', 
  mb: 4,
  border: '3px solid #ddd',
  borderRadius: 2,
  overflow: 'auto',  // Cambia 'hidden' a 'auto' para scroll si es necesario
  bgcolor: '#f5f5f5',
  minHeight: '400px',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'flex-start'  // Alinea al inicio
}}>
  <canvas
    ref={canvasRef}
    onClick={handleCanvasClick}
    style={{
      cursor: corners.length < 4 ? 'crosshair' : 'default',
      display: 'block',
      // IMPORTANTE: NO usar width: '100%' ni maxWidth
      // El canvas debe mostrar su tamaño natural
      background: '#f0f0f0'
    }}
  />
  <img
    ref={imgRef}
    src={api.getPreview(sessionId)}
    alt="Court Preview"
    style={{ display: 'none' }}
  />
  
  {/* Overlay de instrucciones - ajustado */}
  {corners.length < 4 && (
    <Box sx={{
      position: 'absolute',
      top: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      bgcolor: 'rgba(0,0,0,0.7)',
      color: 'white',
      p: 2,
      borderRadius: 2,
      textAlign: 'center',
      pointerEvents: 'none',
      zIndex: 10,
      whiteSpace: 'nowrap'
    }}>
      <Typography variant="h6">
        Click to mark corner {corners.length + 1} of 4
      </Typography>
      <Typography variant="body2">
        {cornerOrder[corners.length]}
      </Typography>
    </Box>
  )}
</Box>
        
        {/* Estadísticas y coordenadas */}
        {corners.length > 0 && (
          <Box sx={{ mb: 3, p: 2, bgcolor: 'grey.50', borderRadius: 2 }}>
            <Typography variant="subtitle1" gutterBottom>
              📍 Marked Points:
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
              {corners.map((point, index) => (
                <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ 
                    width: 20, 
                    height: 20, 
                    borderRadius: '50%', 
                    bgcolor: 'primary.main',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    fontWeight: 'bold'
                  }}>
                    {index + 1}
                  </Box>
                  <Typography variant="body2">
                    {cornerOrder[index]}: ({Math.round(point.x)}, {Math.round(point.y)})
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        )}
        
        {/* Controles */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Button
            variant="outlined"
            onClick={onBack}
            disabled={isProcessing}
            size="large"
          >
            ← Back
          </Button>
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              color="secondary"
              onClick={handleReset}
              disabled={corners.length === 0 || isProcessing}
              size="large"
            >
              Reset All Points
            </Button>
            
            <Button
              variant="contained"
              onClick={handleSaveCorners}
              disabled={corners.length !== 4 || isProcessing}
              startIcon={isProcessing ? <CircularProgress size={20} /> : null}
              size="large"
              sx={{ 
                minWidth: '200px',
                bgcolor: corners.length === 4 ? 'success.main' : 'primary.main',
                '&:hover': {
                  bgcolor: corners.length === 4 ? 'success.dark' : 'primary.dark'
                }
              }}
            >
              {isProcessing ? 'Processing...' : '✓ Save & Continue to Analysis'}
            </Button>
          </Box>
        </Box>
        
        {/* Instrucciones adicionales */}
        <Box sx={{ mt: 4, p: 3, bgcolor: 'info.light', borderRadius: 2 }}>
          <Typography variant="subtitle2" gutterBottom fontWeight="bold">
            💡 Tips for accurate court marking:
          </Typography>
          <Box component="ul" sx={{ pl: 2, color: 'text.secondary' }}>
            <li>Mark the <strong>exact corners</strong> where the court lines intersect</li>
            <li>Follow the order: Top Left → Top Right → Bottom Right → Bottom Left</li>
            <li>Try to click on the <strong>same corner points</strong> that the ball tracker will see</li>
            <li>The system will automatically scale your markings to match the original video resolution</li>
            <li>For best results, ensure all 4 corners are clearly visible in the frame</li>
          </Box>
        </Box>
        
        {/* Información de debug (solo desarrollo) */}
        {process.env.NODE_ENV === 'development' && (
          <Box sx={{ mt: 3, p: 2, bgcolor: 'grey.100', borderRadius: 1 }}>
            <Typography variant="caption" color="text.secondary">
              Debug: Session: {sessionId} | Canvas: {imageSize.width}×{imageSize.height} | 
              Video: {originalVideoSize.width}×{originalVideoSize.height} | 
              Points: {corners.length}
            </Typography>
          </Box>
        )}
      </Paper>
    </Box>
  );
};

export default CourtMarker;