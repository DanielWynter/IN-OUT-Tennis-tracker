import React from 'react';
import { AppBar, Toolbar, Typography, Box, Stepper, Step, StepLabel, Chip } from '@mui/material';
import SportsTennisIcon from '@mui/icons-material/SportsTennis';

const steps = ['Upload Video', 'Mark Court', 'Processing', 'Results'];

const Navbar = ({ currentStep }) => {
  return (
    <AppBar position="static" color="default" elevation={1}>
      <Toolbar>
        <SportsTennisIcon sx={{ mr: 2, color: 'primary.main' }} />
        <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
          Tennis Ball Tracker
        </Typography>
        
        <Box sx={{ display: { xs: 'none', md: 'block' } }}>
          <Stepper activeStep={currentStep - 1} alternativeLabel sx={{ minWidth: 400 }}>
            {steps.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>
        </Box>
        
        <Chip 
          label={`Step ${currentStep} of 4`} 
          color="primary" 
          variant="outlined"
          sx={{ ml: 2 }}
        />
      </Toolbar>
    </AppBar>
  );
};

export default Navbar;