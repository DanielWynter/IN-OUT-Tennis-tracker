import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Box, Container, CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import Home from './components/Home';
import Upload from './components/Upload';
import CourtMarker from './components/CourtMarker';
import Processing from './components/Processing';
import Results from './components/Results';
import Navbar from './components/NavBar';

const theme = createTheme({
  palette: {
    primary: {
      main: '#1976d2',
    },
    secondary: {
      main: '#dc004e',
    },
    background: {
      default: '#f5f5f5',
    },
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    h4: {
      fontWeight: 600,
    },
  },
});

function App() {
  const [sessionId, setSessionId] = React.useState(null);
  const [currentStep, setCurrentStep] = React.useState(1);

  const handleUploadSuccess = (sessionId) => {
    setSessionId(sessionId);
    setCurrentStep(2);
  };

  const handleCornersMarked = () => {
    setCurrentStep(3);
  };

  const handleProcessingComplete = () => {
    setCurrentStep(4);
  };

  const handleBack = () => {
    setCurrentStep(prev => Math.max(1, prev - 1));
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Router>
        <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
          <Navbar currentStep={currentStep} />
          <Container maxWidth="lg" sx={{ py: 4 }}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/upload" element={
                sessionId && currentStep >= 2 ? 
                <Navigate to="/mark-corners" /> : 
                <Upload onUploadSuccess={handleUploadSuccess} />
              } />
              <Route path="/mark-corners" element={
                sessionId ? 
                <CourtMarker 
                  sessionId={sessionId} 
                  onCornersMarked={handleCornersMarked}
                  onBack={handleBack}
                /> : 
                <Navigate to="/upload" />
              } />
              <Route path="/processing" element={
                sessionId && currentStep >= 3 ? 
                <Processing 
                  sessionId={sessionId} 
                  onProcessingComplete={handleProcessingComplete}
                /> : 
                <Navigate to="/mark-corners" />
              } />
              <Route path="/results" element={
                sessionId && currentStep >= 4 ? 
                <Results sessionId={sessionId} /> : 
                <Navigate to="/processing" />
              } />
            </Routes>
          </Container>
        </Box>
      </Router>
    </ThemeProvider>
  );
}

export default App;