import React from 'react';
import { 
  Box, 
  Button, 
  Typography, 
  Paper, 
  Grid,
  Card,
  CardContent,
  CardActions,
  Container,
  Stack
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import SportsTennisIcon from '@mui/icons-material/SportsTennis';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import AnalyticsIcon from '@mui/icons-material/Analytics';
import TimelineIcon from '@mui/icons-material/Timeline';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';

const Home = () => {
  const navigate = useNavigate();

  const handleGetStarted = () => {
    navigate('/upload');
  };

  const features = [
    {
      icon: <SportsTennisIcon sx={{ fontSize: 40 }} />,
      title: 'Ball Tracking',
      description: 'Advanced computer vision to track tennis ball movement in real-time'
    },
    {
      icon: <AnalyticsIcon sx={{ fontSize: 40 }} />,
      title: 'In/Out Detection',
      description: 'Accurate detection of whether the ball landed inside or outside the court'
    },
    {
      icon: <TimelineIcon sx={{ fontSize: 40 }} />,
      title: 'Trajectory Analysis',
      description: 'Visualize ball trajectory with bounce points and statistics'
    }
  ];

  return (
    <Container maxWidth="lg">
      {/* Hero Section */}
      <Paper
        elevation={0}
        sx={{
          textAlign: 'center',
          p: { xs: 4, md: 8 },
          mb: 8,
          bgcolor: 'primary.main',
          color: 'white',
          borderRadius: 4,
          background: 'linear-gradient(135deg, #1976d2 0%, #0d47a1 100%)'
        }}
      >
        <SportsTennisIcon sx={{ fontSize: 80, mb: 3 }} />
        
        <Typography
          variant="h2"
          component="h1"
          gutterBottom
          sx={{
            fontWeight: 800,
            fontSize: { xs: '2.5rem', md: '3.5rem' }
          }}
        >
          Tennis Ball Tracker
        </Typography>
        
        <Typography
          variant="h5"
          component="h2"
          gutterBottom
          sx={{
            opacity: 0.9,
            mb: 4,
            fontSize: { xs: '1.2rem', md: '1.5rem' }
          }}
        >
          AI-powered ball tracking and in/out detection for your tennis matches
        </Typography>
        
        <Button
          variant="contained"
          size="large"
          onClick={handleGetStarted}
          sx={{
            bgcolor: 'white',
            color: 'primary.main',
            px: 6,
            py: 2,
            fontSize: '1.1rem',
            fontWeight: 600,
            '&:hover': {
              bgcolor: '#f5f5f5',
              transform: 'translateY(-2px)'
            },
            transition: 'all 0.3s ease'
          }}
          endIcon={<ArrowForwardIcon />}
        >
          Get Started
        </Button>
      </Paper>

      {/* How It Works */}
      <Typography
        variant="h3"
        align="center"
        gutterBottom
        sx={{ mb: 6, fontWeight: 600 }}
      >
        How It Works
      </Typography>

      <Grid container spacing={4} sx={{ mb: 8 }}>
        {[
          {
            step: 1,
            title: 'Upload Your Match',
            description: 'Upload a video of your tennis match (MP4, AVI, MOV, MKV)'
          },
          {
            step: 2,
            title: 'Mark Court Corners',
            description: 'Click the four corners of the court in the correct order'
          },
          {
            step: 3,
            title: 'AI Processing',
            description: 'Our system tracks the ball and analyzes bounces'
          },
          {
            step: 4,
            title: 'View Results',
            description: 'Watch the analyzed video with in/out calls and statistics'
          }
        ].map((item, index) => (
          <Grid item xs={12} sm={6} md={3} key={index}>
            <Card
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                p: 3,
                borderRadius: 3,
                transition: 'all 0.3s ease',
                '&:hover': {
                  transform: 'translateY(-8px)',
                  boxShadow: 6
                }
              }}
            >
              <Box
                sx={{
                  width: 60,
                  height: 60,
                  borderRadius: '50%',
                  bgcolor: 'primary.main',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.5rem',
                  fontWeight: 700,
                  mb: 3
                }}
              >
                {item.step}
              </Box>
              
              <Typography variant="h5" gutterBottom fontWeight={600}>
                {item.title}
              </Typography>
              
              <Typography variant="body1" color="text.secondary">
                {item.description}
              </Typography>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Features */}
      <Typography
        variant="h3"
        align="center"
        gutterBottom
        sx={{ mb: 6, fontWeight: 600 }}
      >
        Features
      </Typography>

      <Grid container spacing={4} sx={{ mb: 8 }}>
        {features.map((feature, index) => (
          <Grid item xs={12} md={4} key={index}>
            <Card
              sx={{
                height: '100%',
                p: 3,
                borderRadius: 3,
                textAlign: 'center',
                transition: 'all 0.3s ease',
                '&:hover': {
                  transform: 'translateY(-8px)',
                  boxShadow: 6
                }
              }}
            >
              <Box sx={{ color: 'primary.main', mb: 2 }}>
                {feature.icon}
              </Box>
              
              <Typography variant="h5" gutterBottom fontWeight={600}>
                {feature.title}
              </Typography>
              
              <Typography variant="body1" color="text.secondary">
                {feature.description}
              </Typography>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* CTA Section */}
      <Paper
        elevation={0}
        sx={{
          textAlign: 'center',
          p: { xs: 4, md: 6 },
          mb: 4,
          bgcolor: 'secondary.light',
          borderRadius: 4,
          color: 'secondary.contrastText'
        }}
      >
        <Typography
          variant="h4"
          gutterBottom
          sx={{ fontWeight: 600, mb: 3 }}
        >
          Ready to Analyze Your Tennis Match?
        </Typography>
        
        <Typography
          variant="h6"
          gutterBottom
          sx={{ opacity: 0.9, mb: 4 }}
        >
          Upload your video and get instant ball tracking analysis
        </Typography>
        
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          justifyContent="center"
        >
          <Button
            variant="contained"
            size="large"
            onClick={handleGetStarted}
            startIcon={<PlayArrowIcon />}
            sx={{
              px: 6,
              py: 2,
              fontSize: '1.1rem',
              fontWeight: 600,
              bgcolor: 'secondary.main',
              '&:hover': {
                bgcolor: 'secondary.dark',
                transform: 'translateY(-2px)'
              },
              transition: 'all 0.3s ease'
            }}
          >
            Start Analysis
          </Button>
          
          <Button
            variant="outlined"
            size="large"
            sx={{
              px: 6,
              py: 2,
              fontSize: '1.1rem',
              fontWeight: 600,
              borderWidth: 2,
              color: 'secondary.contrastText',
              borderColor: 'secondary.contrastText',
              '&:hover': {
                borderWidth: 2,
                bgcolor: 'rgba(255,255,255,0.1)',
                transform: 'translateY(-2px)'
              },
              transition: 'all 0.3s ease'
            }}
          >
            Learn More
          </Button>
        </Stack>
      </Paper>

      {/* Footer Note */}
      <Typography
        variant="body2"
        align="center"
        color="text.secondary"
        sx={{ mt: 4, mb: 2 }}
      >
        This system uses computer vision and AI to analyze tennis matches.
        Results are for informational purposes only.
      </Typography>
    </Container>
  );
};

export default Home;