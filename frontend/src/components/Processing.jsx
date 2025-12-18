import React, { useState, useEffect, useRef } from 'react';  // Añade useRef
import { 
  Box, 
  Typography, 
  Paper, 
  LinearProgress,
  CircularProgress,
  Alert,
  Button
} from '@mui/material';
import SportsTennisIcon from '@mui/icons-material/SportsTennis';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import api from '../services/api';

const Processing = ({ sessionId, onProcessingComplete }) => {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Initializing...');
  const [error, setError] = useState('');
  const [processingStatus, setProcessingStatus] = useState(null);
  const [processedVideoUrl, setProcessedVideoUrl] = useState(null);
  const [isProcessingComplete, setIsProcessingComplete] = useState(false);
  
  // CORRECCIÓN: Usar useRef en lugar de useState para el intervalo
  const checkingIntervalRef = useRef(null);
  const hasStartedRef = useRef(false); // Para evitar doble inicio

  useEffect(() => {
    if (!hasStartedRef.current) {
      hasStartedRef.current = true;
      startProcessing();
    }
    
    // Limpiar intervalo al desmontar
    return () => {
      if (checkingIntervalRef.current) {
        clearInterval(checkingIntervalRef.current);
      }
    };
  }, []); // Solo ejecutar una vez

  // Función para verificar el estado del procesamiento
  const checkProcessingStatus = async () => {
    try {
      console.log(`Checking status for session: ${sessionId}`);
      
      const response = await api.getSessionStatus(sessionId);
      const data = response.data;
      
      console.log('Status response:', data);
      setProcessingStatus(data);
      
      // Actualizar progreso basado en el estado real
      let newProgress = 0;
      let newStatus = 'Waiting...';
      
      if (data.uploaded) {
        newProgress = 20;
        newStatus = 'Video uploaded';
      }
      if (data.corners_marked) {
        newProgress = 40;
        newStatus = 'Court marked';
      }
      if (data.processing || data.processing_completed) {
        newProgress = 60;
        newStatus = 'Processing video...';
      }
      
      // Si el backend está procesando
      if (data.processing && !data.processing_completed) {
        newProgress = 75;
        newStatus = 'Tracking ball...';
      }
      
      // Si el procesamiento está completado
      if (data.processing_completed) {
        newProgress = 90;
        newStatus = 'Finalizing...';
        
        // Si hay video procesado
        if (data.processed) {
          newProgress = 100;
          newStatus = 'Processing complete!';
          setIsProcessingComplete(true);
          
          // CORRECCIÓN: URL SIN timestamp - evitar recargas constantes
          const videoUrl = `/api/session/${sessionId}/processed-video`;
          setProcessedVideoUrl(videoUrl);
          
          // Detener la verificación
          if (checkingIntervalRef.current) {
            clearInterval(checkingIntervalRef.current);
            checkingIntervalRef.current = null;
          }
        }
        
        // Si hubo error en el procesamiento
        if (!data.processing_success) {
          setError('Processing failed. Please try again.');
          if (checkingIntervalRef.current) {
            clearInterval(checkingIntervalRef.current);
            checkingIntervalRef.current = null;
          }
        }
      }
      
      setProgress(newProgress);
      setStatus(newStatus);
      
    } catch (err) {
      console.error('Error checking status:', err);
    }
  };

  const startProcessing = async () => {
    try {
      setStatus('Starting video processing...');
      setProgress(10);
      
      console.log('Initiating processing for session:', sessionId);
      
      // Iniciar el procesamiento
      const response = await api.processVideo(sessionId);
      console.log('Process video response:', response.data);
      
      if (response.data.success) {
        setStatus('Processing started...');
        setProgress(30);
        
        // CORRECCIÓN: Usar la referencia, no estado
        // Limpiar cualquier intervalo existente
        if (checkingIntervalRef.current) {
          clearInterval(checkingIntervalRef.current);
        }
        
        // Iniciar verificación periódica cada 3 segundos
        checkingIntervalRef.current = setInterval(checkProcessingStatus, 3000);
        
        // Primera verificación inmediata
        setTimeout(checkProcessingStatus, 1000);
        
      } else {
        setError('Failed to start processing: ' + (response.data.error || 'Unknown error'));
      }
    } catch (err) {
      console.error('Processing error:', err);
      setError('An error occurred during processing: ' + (err.message || 'Unknown error'));
    }
  };

  const handleViewResults = () => {
    if (onProcessingComplete) {
      onProcessingComplete();
    }
  };

  const handleRetry = () => {
    setError('');
    setProgress(0);
    setStatus('Initializing...');
    setIsProcessingComplete(false);
    setProcessedVideoUrl(null);
    hasStartedRef.current = false;
    
    // Limpiar intervalo si existe
    if (checkingIntervalRef.current) {
      clearInterval(checkingIntervalRef.current);
      checkingIntervalRef.current = null;
    }
    
    startProcessing();
  };

  // Si ya tenemos el video procesado, mostrar opción para verlo
  if (isProcessingComplete && processedVideoUrl) {
    return (
      <Box sx={{ maxWidth: 800, mx: 'auto', p: 3 }}>
        <Paper elevation={3} sx={{ p: 4, textAlign: 'center' }}>
          <CheckCircleIcon sx={{ fontSize: 80, color: 'success.main', mb: 2 }} />
          
          <Typography variant="h4" gutterBottom color="success.main">
            Processing Complete!
          </Typography>
          
          <Typography variant="body1" paragraph color="text.secondary">
            Your tennis match has been analyzed successfully.
          </Typography>
          
          {processingStatus && processingStatus.bounce_count > 0 && (
            <Alert severity="success" sx={{ mb: 3 }}>
              <Typography variant="body1">
                <strong>Analysis Results:</strong>
                <br />
                • {processingStatus.bounce_count || 0} bounce points detected
                <br />
                • Ball tracking completed successfully
              </Typography>
            </Alert>
          )}
          
          <Box sx={{ my: 4 }}>
            <Typography variant="h6" gutterBottom>
              Processed Video Preview
            </Typography>
            
            <Box sx={{ my: 3, bgcolor: 'black', borderRadius: '8px', overflow: 'hidden' }}>
              {/* CORRECCIÓN: Añadir key a video para forzar recarga solo cuando cambia la URL */}
              <video 
                key={processedVideoUrl} // Esto ayuda a React a manejar la recarga
                src={processedVideoUrl} 
                controls 
                width="100%" 
                style={{ maxHeight: '400px' }}
                autoPlay
                muted
              >
                Your browser does not support the video tag.
              </video>
            </Box>
            
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              The video shows ball tracking (green/red circles) and in/out determinations.
            </Typography>
          </Box>
          
          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, mt: 3 }}>
            <Button 
              variant="contained" 
              color="primary" 
              size="large"
              onClick={handleViewResults}
            >
              View Detailed Results
            </Button>
            
            {/* CORRECCIÓN: Añadir cache busting solo en la descarga, no en la vista */}
            <Button 
              variant="outlined" 
              color="secondary"
              size="large"
              component="a"
              href={`${processedVideoUrl}?download=true&t=${Date.now()}`} // Cache busting solo para descarga
              target="_blank"
              download={`tennis-analysis-${sessionId}.mp4`}
            >
              Download Video
            </Button>
          </Box>
          
          <Box sx={{ mt: 4, p: 3, bgcolor: 'grey.50', borderRadius: 1, textAlign: 'left' }}>
            <Typography variant="subtitle2" gutterBottom color="text.primary">
              <strong>Video Analysis Legend:</strong>
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Box sx={{ width: 20, height: 20, borderRadius: '50%', bgcolor: 'green', mr: 1 }} />
                <Typography variant="caption">Detected ball position</Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Box sx={{ width: 20, height: 20, borderRadius: '50%', bgcolor: 'orange', mr: 1 }} />
                <Typography variant="caption">Kalman filter prediction</Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Box sx={{ width: 24, height: 24, borderRadius: '50%', border: '2px solid green', mr: 1 }} />
                <Typography variant="caption">Ball IN (inside court)</Typography>
              </Box>
              <Box sx={{ display: '-flex', alignItems: 'center' }}>
                <Box sx={{ width: 24, height: 24, borderRadius: '50%', border: '2px solid red', mr: 1 }} />
                <Typography variant="caption">Ball OUT (outside court)</Typography>
              </Box>
            </Box>
          </Box>
        </Paper>
      </Box>
    );
  }

  // Si hay error
  if (error) {
    return (
      <Box sx={{ maxWidth: 600, mx: 'auto', p: 3 }}>
        <Paper elevation={3} sx={{ p: 4, textAlign: 'center' }}>
          <Alert severity="error" sx={{ mb: 3 }}>
            <Typography variant="h6">Processing Error</Typography>
            <Typography variant="body2">{error}</Typography>
          </Alert>
          
          <Button 
            variant="contained" 
            color="primary"
            onClick={handleRetry}
            sx={{ mr: 2 }}
          >
            Try Again
          </Button>
          
          <Button 
            variant="outlined"
            onClick={() => window.location.reload()}
          >
            Restart Process
          </Button>
        </Paper>
      </Box>
    );
  }

  // Estado normal de procesamiento
  return (
    <Box sx={{ maxWidth: 600, mx: 'auto', p: 3 }}>
      <Paper elevation={3} sx={{ p: 4, textAlign: 'center' }}>
        <SportsTennisIcon sx={{ fontSize: 80, color: 'primary.main', mb: 2 }} />
        
        <Typography variant="h4" gutterBottom color="primary">
          Processing Your Match
        </Typography>
        
        <Typography variant="body1" paragraph color="text.secondary">
          Our AI is analyzing your tennis match video to track the ball and determine in/out calls.
        </Typography>
        
        <Box sx={{ my: 4 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <CircularProgress 
              variant="determinate" 
              value={progress} 
              size={60}
              sx={{ mr: 2 }}
            />
            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="body2" color="text.secondary">
                {status}
              </Typography>
              <LinearProgress 
                variant="determinate" 
                value={progress} 
                sx={{ mt: 1 }}
              />
            </Box>
          </Box>
          
          <Typography variant="h6" color="primary">
            {progress}%
          </Typography>
        </Box>
        
        {processingStatus && (
          <Box sx={{ mt: 3, p: 2, bgcolor: 'info.light', borderRadius: 1 }}>
            <Typography variant="body2">
              <strong>Current Status:</strong>
              <br />
              {processingStatus.uploaded && '✓ Video uploaded'}
              <br />
              {processingStatus.corners_marked && '✓ Court corners marked'}
              <br />
              {processingStatus.processing && '✓ Processing in progress'}
              <br />
              {processingStatus.processing_completed && '✓ Processing completed'}
              <br />
              {processingStatus.processed && '✓ Video generated'}
            </Typography>
          </Box>
        )}
        
        <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
          This may take 1-5 minutes depending on the length of your video.
          Please do not close this window.
        </Typography>
        
        <Box sx={{ mt: 4, p: 3, bgcolor: 'grey.50', borderRadius: 1, textAlign: 'left' }}>
          <Typography variant="subtitle2" gutterBottom color="text.primary">
            <strong>What's happening:</strong>
          </Typography>
          <ul style={{ marginTop: 8, marginLeft: 20, color: 'text.secondary' }}>
            <li>Applying court perspective transformation</li>
            <li>Loading YOLO model for ball detection</li>
            <li>Tracking ball trajectory frame by frame</li>
            <li>Detecting bounce points on the court surface</li>
            <li>Determining whether each bounce is IN or OUT</li>
            <li>Generating analyzed video with visualizations</li>
          </ul>
        </Box>
      </Paper>
    </Box>
  );
};

export default Processing;