// VideoPlayer.jsx - Reemplaza el useEffect principal
import React, { useState, useRef, useEffect, useMemo } from 'react';

const VideoPlayer = ({ 
  src, 
  title = "Tennis Analysis Video",
  downloadable = false,
  onDownload,
  showControls = true,
  autoPlay = false,
  loop = false,
  poster = null,
  height = 500
}) => {
  const videoRef = useRef(null);
  const [videoSrc, setVideoSrc] = useState('');
  
  // Usar useMemo para estabilizar la URL
  const stableVideoSrc = useMemo(() => {
    if (!src) return '';
    
    // Extraer la URL base sin parámetros de timestamp
    const baseUrl = src.split('?')[0];
    return baseUrl;
  }, [src]);

  useEffect(() => {
    if (stableVideoSrc && videoRef.current) {
      const videoElement = videoRef.current;
      
      // Solo cambiar la fuente si es diferente
      if (videoElement.src !== stableVideoSrc) {
        const currentTime = videoElement.currentTime;
        videoElement.src = stableVideoSrc;
        
        // Restaurar tiempo de reproducción si no es 0
        if (currentTime > 0) {
          videoElement.currentTime = currentTime;
        }
        
        // Cargar el video
        videoElement.load();
        
        // Si estaba reproduciéndose, continuar
        if (!videoElement.paused && !videoElement.ended) {
          videoElement.play().catch(console.error);
        }
      }
    }
  }, [stableVideoSrc]);


  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
    } else {
      video.play().catch(error => {
        console.error('Error playing video:', error);
      });
    }
  };

  const handleSeek = (event, newValue) => {
    const video = videoRef.current;
    if (!video) return;

    const seekTime = (newValue / 100) * duration;
    video.currentTime = seekTime;
    setCurrentTime(seekTime);
  };

  const handleVolumeChange = (event, newValue) => {
    const video = videoRef.current;
    if (!video) return;

    const newVolume = newValue / 100;
    setVolume(newVolume);
    video.volume = newVolume;
    setIsMuted(newVolume === 0);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;

    const newMutedState = !isMuted;
    video.muted = newMutedState;
    setIsMuted(newMutedState);
  };

  const changePlaybackRate = (rate) => {
    const video = videoRef.current;
    if (!video) return;

    video.playbackRate = rate;
    setPlaybackRate(rate);
    setShowSpeedOptions(false);
  };

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;

    if (!isFullscreen) {
      if (container.requestFullscreen) {
        container.requestFullscreen();
      } else if (container.webkitRequestFullscreen) {
        container.webkitRequestFullscreen();
      } else if (container.msRequestFullscreen) {
        container.msRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      } else if (document.msExitFullscreen) {
        document.msExitFullscreen();
      }
    }
  };

  const handleRestart = () => {
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = 0;
    setCurrentTime(0);
    if (!isPlaying) {
      video.play().catch(error => {
        console.error('Error playing video:', error);
      });
    }
  };

  const formatTime = (time) => {
    if (!time || isNaN(time)) return '0:00';
    
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  return (
    <Paper 
      ref={containerRef}
      elevation={6}
      sx={{ 
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 2,
        bgcolor: 'black',
        height: height,
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* Video Title */}
      {title && (
        <Box sx={{ 
          position: 'absolute', 
          top: 0, 
          left: 0, 
          right: 0, 
          p: 2,
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.7), transparent)',
          zIndex: 2
        }}>
          <Typography 
            variant="h6" 
            sx={{ 
              color: 'white', 
              textAlign: 'center',
              fontWeight: 600,
              textShadow: '2px 2px 4px rgba(0,0,0,0.5)'
            }}
          >
            {title}
          </Typography>
        </Box>
      )}

      {/* Loading Overlay */}
      {isLoading && (
        <Box sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0, 0, 0, 0.7)',
          zIndex: 10
        }}>
          <Box className="loading-spinner" />
        </Box>
      )}

      {/* Video Element */}
      <Box sx={{ flexGrow: 1, position: 'relative' }}>
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          autoPlay={autoPlay}
          loop={loop}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            outline: 'none'
          }}
          onClick={togglePlay}
          preload="metadata"
        />
      </Box>

      {/* Custom Video Controls */}
      {showControls && (
        <Box sx={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          p: 2,
          background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)',
          opacity: 0.9,
          transition: 'opacity 0.3s',
          '&:hover': {
            opacity: 1
          },
          zIndex: 2
        }}>
          {/* Progress Bar */}
          <Box sx={{ mb: 2 }}>
            <Slider
              value={(currentTime / duration) * 100 || 0}
              onChange={handleSeek}
              size="small"
              sx={{
                color: '#fff',
                '& .MuiSlider-track': {
                  border: 'none',
                },
                '& .MuiSlider-thumb': {
                  width: 16,
                  height: 16,
                  backgroundColor: '#fff',
                  '&:hover, &.Mui-focusVisible': {
                    boxShadow: '0 0 0 8px rgba(255, 255, 255, 0.16)',
                  },
                  '&.Mui-active': {
                    width: 20,
                    height: 20,
                  },
                },
                '& .MuiSlider-rail': {
                  opacity: 0.5,
                  backgroundColor: '#bfbfbf',
                },
              }}
            />
            <Box sx={{ 
              display: 'flex', 
              justifyContent: 'space-between',
              alignItems: 'center',
              mt: -1
            }}>
              <Typography variant="caption" sx={{ color: 'white' }}>
                {formatTime(currentTime)}
              </Typography>
              <Chip 
                label={`${playbackRate}x`}
                size="small"
                sx={{ 
                  bgcolor: 'rgba(255,255,255,0.2)',
                  color: 'white',
                  cursor: 'pointer',
                  '&:hover': {
                    bgcolor: 'rgba(255,255,255,0.3)'
                  }
                }}
                onClick={() => setShowSpeedOptions(!showSpeedOptions)}
                icon={<SpeedIcon sx={{ fontSize: 14 }} />}
              />
              <Typography variant="caption" sx={{ color: 'white' }}>
                {formatTime(duration)}
              </Typography>
            </Box>
          </Box>

          {/* Control Buttons */}
          <Stack 
            direction="row" 
            spacing={2}
            alignItems="center"
            justifyContent="space-between"
          >
            {/* Left Controls */}
            <Stack direction="row" spacing={1} alignItems="center">
              <Tooltip title={isPlaying ? "Pause" : "Play"}>
                <IconButton 
                  onClick={togglePlay}
                  sx={{ 
                    color: 'white',
                    bgcolor: 'rgba(255,255,255,0.1)',
                    '&:hover': {
                      bgcolor: 'rgba(255,255,255,0.2)'
                    }
                  }}
                >
                  {isPlaying ? <PauseIcon /> : <PlayArrowIcon />}
                </IconButton>
              </Tooltip>

              <Tooltip title="Restart">
                <IconButton 
                  onClick={handleRestart}
                  sx={{ color: 'white' }}
                >
                  <ReplayIcon />
                </IconButton>
              </Tooltip>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Tooltip title={isMuted ? "Unmute" : "Mute"}>
                  <IconButton 
                    onClick={toggleMute}
                    sx={{ color: 'white' }}
                  >
                    {isMuted ? <VolumeOffIcon /> : <VolumeUpIcon />}
                  </IconButton>
                </Tooltip>
                
                <Slider
                  value={isMuted ? 0 : volume * 100}
                  onChange={handleVolumeChange}
                  size="small"
                  sx={{
                    width: 80,
                    color: '#fff',
                    '& .MuiSlider-track': {
                      border: 'none',
                    },
                    '& .MuiSlider-thumb': {
                      width: 12,
                      height: 12,
                      backgroundColor: '#fff',
                    },
                    '& .MuiSlider-rail': {
                      opacity: 0.5,
                      backgroundColor: '#bfbfbf',
                    },
                  }}
                />
              </Box>
            </Stack>

            {/* Right Controls */}
            <Stack direction="row" spacing={1}>
              {downloadable && onDownload && (
                <Tooltip title="Download Video">
                  <IconButton 
                    onClick={onDownload}
                    sx={{ color: 'white' }}
                  >
                    <DownloadIcon />
                  </IconButton>
                </Tooltip>
              )}

              <Tooltip title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}>
                <IconButton 
                  onClick={toggleFullscreen}
                  sx={{ color: 'white' }}
                >
                  {isFullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
                </IconButton>
              </Tooltip>
            </Stack>
          </Stack>
        </Box>
      )}

      {/* Playback Speed Options */}
      {showSpeedOptions && (
        <Paper 
          sx={{
            position: 'absolute',
            bottom: 120,
            right: 16,
            p: 1,
            bgcolor: 'rgba(0,0,0,0.9)',
            borderRadius: 2,
            zIndex: 3,
            minWidth: 80
          }}
        >
          <Stack spacing={0.5}>
            {playbackRates.map(rate => (
              <Box
                key={rate}
                onClick={() => changePlaybackRate(rate)}
                sx={{
                  px: 2,
                  py: 1,
                  cursor: 'pointer',
                  borderRadius: 1,
                  color: playbackRate === rate ? 'primary.main' : 'white',
                  bgcolor: playbackRate === rate ? 'rgba(25, 118, 210, 0.2)' : 'transparent',
                  '&:hover': {
                    bgcolor: 'rgba(255,255,255,0.1)'
                  },
                  textAlign: 'center'
                }}
              >
                <Typography variant="body2">
                  {rate === 1 ? 'Normal' : `${rate}x`}
                </Typography>
              </Box>
            ))}
          </Stack>
        </Paper>
      )}

      {/* Play/Pause Overlay */}
      {!isPlaying && !isLoading && (
        <Box
          onClick={togglePlay}
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            bgcolor: 'rgba(0, 0, 0, 0.3)',
            zIndex: 1,
            transition: 'background-color 0.3s',
            '&:hover': {
              bgcolor: 'rgba(0, 0, 0, 0.5)'
            }
          }}
        >
          <IconButton
            sx={{
              color: 'white',
              bgcolor: 'rgba(0, 0, 0, 0.5)',
              width: 80,
              height: 80,
              '&:hover': {
                bgcolor: 'rgba(0, 0, 0, 0.7)',
                transform: 'scale(1.1)'
              },
              transition: 'all 0.3s'
            }}
          >
            <PlayArrowIcon sx={{ fontSize: 40 }} />
          </IconButton>
        </Box>
      )}
    </Paper>
  );
};

export default VideoPlayer;