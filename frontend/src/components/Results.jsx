import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Typography, 
  Paper, 
  Button,
  Alert,
  Card,
  CardContent,
  Grid,
  CircularProgress
} from '@mui/material';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import DownloadIcon from '@mui/icons-material/Download';
import ReplayIcon from '@mui/icons-material/Replay';
import HomeIcon from '@mui/icons-material/Home';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

const Results = ({ sessionId }) => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [analysisData, setAnalysisData] = useState(null);

  useEffect(() => {
    loadResults();
  }, []);

  const loadResults = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      console.log('Loading results for session:', sessionId);
      
      // 1. Primero obtener el estado para ver si hay video procesado
      const statusResponse = await api.getSessionStatus(sessionId);
      const statusData = statusResponse.data;
      
      console.log('Status data:', statusData);
      setAnalysisData(statusData);
      
      // 2. Verificar si hay video procesado
      if (statusData.processed) {
        // Usar la nueva ruta del video procesado
        const videoUrl = `/api/session/${sessionId}/processed-video?t=${Date.now()}`;
        console.log('Setting video URL:', videoUrl);
        setVideoUrl(videoUrl);
      } else if (statusData.processing_completed && statusData.processing_success) {
        // El procesamiento terminó exitosamente, intentar obtener el video
        const videoUrl = `/api/session/${sessionId}/processed-video?t=${Date.now()}`;
        console.log('Trying processed video URL:', videoUrl);
        setVideoUrl(videoUrl);
        
        // También intentar con la ruta antigua por compatibilidad
        setTimeout(() => {
          const oldVideoUrl = api.getResultVideo(sessionId);
          console.log('Also trying old video URL:', oldVideoUrl);
        }, 100);
      } else if (statusData.processing) {
        setError('Video is still processing. Please wait a moment and refresh.');
      } else {
        setError('No processed video found. Please start the analysis process again.');
      }
      
    } catch (err) {
      console.error('Error loading results:', err);
      setError('Failed to load results. Please try again or restart the analysis.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownload = () => {
    if (!videoUrl) return;
    
    try {
      const link = document.createElement('a');
      link.href = videoUrl;
      link.download = `tennis_analysis_${sessionId}.mp4`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Download error:', err);
      setError('Could not download video. Try right-clicking the video and selecting "Save as".');
    }
  };

  const handleNewAnalysis = () => {
    navigate('/');
  };

  const handleRetry = () => {
    setIsLoading(true);
    setError('');
    setVideoUrl('');
    loadResults();
  };

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 500, flexDirection: 'column', gap: 2 }}>
        <CircularProgress size={60} />
        <Typography variant="h6">Loading analysis results...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto', p: 3 }}>
      <Paper elevation={3} sx={{ p: 4 }}>
        <Typography variant="h3" gutterBottom align="center" color="primary">
          🎾 Analysis Results
        </Typography>
        
        <Typography variant="h6" align="center" gutterBottom color="text.secondary">
          Tennis Ball Tracking Analysis Complete
        </Typography>
        
        {analysisData && analysisData.bounce_count > 0 && (
          <Alert severity="success" sx={{ mb: 3, textAlign: 'center' }}>
            <Typography variant="body1">
              <strong>✓ Analysis Successful!</strong> Detected {analysisData.bounce_count} bounce points.
            </Typography>
          </Alert>
        )}
        
        {error ? (
          <Box sx={{ mb: 4 }}>
            <Alert 
              severity="error" 
              sx={{ mb: 2 }}
              action={
                <Button color="inherit" size="small" onClick={handleRetry}>
                  Retry
                </Button>
              }
            >
              <Typography variant="body1">{error}</Typography>
            </Alert>
            
            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2 }}>
              <Button
                variant="outlined"
                startIcon={<ReplayIcon />}
                onClick={handleNewAnalysis}
              >
                Start New Analysis
              </Button>
              <Button
                variant="contained"
                onClick={handleRetry}
              >
                Reload Results
              </Button>
            </Box>
          </Box>
        ) : (
          <>
            <Grid container spacing={3} sx={{ mb: 4 }}>
              <Grid item xs={12} md={8}>
                <Card>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      Analyzed Video
                    </Typography>
                    
                    {videoUrl ? (
                      <>
                        <Box sx={{ position: 'relative', bgcolor: 'black', borderRadius: 1, overflow: 'hidden' }}>
                          <video
                            controls
                            src={videoUrl}
                            style={{ width: '100%', display: 'block' }}
                            autoPlay
                            muted
                            preload="metadata"
                            poster={api.getPreview(sessionId)}
                          >
                            Your browser does not support the video tag.
                          </video>
                        </Box>
                        
                        <Box sx={{ display: 'flex', gap: 2, mt: 2, flexWrap: 'wrap' }}>
                          <Button
                            variant="contained"
                            startIcon={<PlayCircleIcon />}
                            onClick={() => {
                              const videoElement = document.querySelector('video');
                              if (videoElement) videoElement.play();
                            }}
                          >
                            Play Video
                          </Button>
                          <Button
                            variant="outlined"
                            startIcon={<DownloadIcon />}
                            onClick={handleDownload}
                          >
                            Download Video
                          </Button>
                          <Button
                            variant="text"
                            onClick={() => {
                              const videoElement = document.querySelector('video');
                              if (videoElement) {
                                videoElement.requestFullscreen();
                              }
                            }}
                          >
                            Full Screen
                          </Button>
                        </Box>
                        
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                          <strong>Tip:</strong> Use the video controls to play, pause, and navigate through the analysis.
                        </Typography>
                      </>
                    ) : (
                      <Box sx={{ textAlign: 'center', py: 4 }}>
                        <Typography variant="body1" color="text.secondary">
                          Video not available. The processing may not have completed.
                        </Typography>
                      </Box>
                    )}
                  </CardContent>
                </Card>
              </Grid>
              
              <Grid item xs={12} md={4}>
                <Card sx={{ height: '100%' }}>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      📊 Analysis Summary
                    </Typography>
                    
                    {analysisData ? (
                      <Box sx={{ mb: 3 }}>
                        <Typography variant="body2">
                          <strong>Session ID:</strong> {sessionId}
                        </Typography>
                        <Typography variant="body2">
                          <strong>Bounce Points Detected:</strong> {analysisData.bounce_count || 0}
                        </Typography>
                        <Typography variant="body2">
                          <strong>Status:</strong> {analysisData.processed ? 'Completed' : 'Processing'}
                        </Typography>
                      </Box>
                    ) : null}
                    
                    <Typography variant="h6" gutterBottom>
                      🎨 Visualization Legend
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 20, height: 20, bgcolor: '#00ff00', borderRadius: '50%' }} />
                        <Typography variant="body2">
                          <strong>Green circle:</strong> Ball detected by AI
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 20, height: 20, bgcolor: '#ffa500', borderRadius: '50%' }} />
                        <Typography variant="body2">
                          <strong>Orange circle:</strong> Kalman filter prediction
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 24, height: 24, border: '2px solid #00ff00', borderRadius: '50%' }} />
                        <Typography variant="body2">
                          <strong>Green ring:</strong> Ball bounce IN (inside court)
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 24, height: 24, border: '2px solid #ff0000', borderRadius: '50%' }} />
                        <Typography variant="body2">
                          <strong>Red ring:</strong> Ball bounce OUT (outside court)
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 20, height: 20, border: '2px solid #ffff00', borderRadius: '50%' }} />
                        <Typography variant="body2">
                          <strong>Yellow polygon:</strong> Court boundaries
                        </Typography>
                      </Box>
                    </Box>
                    
                    <Box sx={{ mt: 3, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                      <Typography variant="body2" color="text.secondary">
                        <strong>ℹ️ How it works:</strong> The system uses computer vision to track the tennis ball frame by frame, detect bounces, and determine if they land inside or outside the court boundaries you marked.
                      </Typography>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          </>
        )}
        
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4, pt: 3, borderTop: '1px solid #eee' }}>
          <Button
            variant="outlined"
            startIcon={<ReplayIcon />}
            onClick={handleNewAnalysis}
            size="large"
          >
            Analyze Another Video
          </Button>
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              onClick={() => navigate('/processing')}
            >
              Back to Processing
            </Button>
            
            <Button
              variant="contained"
              startIcon={<HomeIcon />}
              onClick={() => navigate('/')}
              size="large"
            >
              Back to Home
            </Button>
          </Box>
        </Box>
      </Paper>
    </Box>
  );
};

export default Results;