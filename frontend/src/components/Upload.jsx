import React, { useState } from 'react';
import { 
  Box, 
  Button, 
  Typography, 
  Paper, 
  Alert,
  CircularProgress 
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import api from '../services/api';

const Upload = ({ onUploadSuccess, onBack }) => {
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const handleFileSelect = (event) => {
    const selectedFile = event.target.files[0];
    if (selectedFile) {
      validateAndSetFile(selectedFile);
    }
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragOver(false);
    
    const droppedFile = event.dataTransfer.files[0];
    if (droppedFile) {
      validateAndSetFile(droppedFile);
    }
  };

  const validateAndSetFile = (selectedFile) => {
    // Check file type
    const allowedTypes = ['video/mp4', 'video/avi', 'video/mov', 'video/mkv'];
    if (!allowedTypes.includes(selectedFile.type)) {
      setError('Please upload a video file (MP4, AVI, MOV, or MKV)');
      return;
    }
    
    // Check file size (max 100MB)
    if (selectedFile.size > 100 * 1024 * 1024) {
      setError('File size must be less than 100MB');
      return;
    }
    
    setFile(selectedFile);
    setError('');
  };

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a video file first');
      return;
    }
    
    setIsUploading(true);
    setError('');
    
    try {
      const response = await api.uploadVideo(file);
      
      if (response.data.success) {
        onUploadSuccess(response.data.session_id);
      } else {
        setError('Upload failed. Please try again.');
      }
    } catch (err) {
      console.error('Upload error:', err);
      setError(err.response?.data?.error || 'Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 600, mx: 'auto', p: 3 }}>
      <Paper elevation={3} sx={{ p: 4 }}>
        <Typography variant="h4" gutterBottom align="center" color="primary">
          Upload Tennis Match Video
        </Typography>
        
        <Typography variant="body1" paragraph align="center">
          Upload a video of your tennis match for ball tracking analysis.
        </Typography>
        
        <Box
          sx={{
            border: '2px dashed',
            borderColor: dragOver ? 'primary.main' : 'grey.400',
            borderRadius: 2,
            p: 6,
            textAlign: 'center',
            backgroundColor: dragOver ? 'primary.light' : 'grey.50',
            mb: 3,
            cursor: 'pointer',
            transition: 'all 0.3s ease'
          }}
          onClick={() => document.getElementById('file-input').click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            id="file-input"
            type="file"
            accept="video/*"
            onChange={handleFileSelect}
            style={{ display: 'none' }}
            disabled={isUploading}
          />
          
          <CloudUploadIcon sx={{ fontSize: 60, color: 'primary.main', mb: 2 }} />
          
          <Typography variant="h6" gutterBottom>
            {file ? file.name : 'Click to select or drag & drop video'}
          </Typography>
          
          <Typography variant="body2" color="text.secondary">
            Supported formats: MP4, AVI, MOV, MKV (Max 100MB)
          </Typography>
          
          <Button 
            variant="outlined" 
            sx={{ mt: 2 }}
            onClick={(e) => {
              e.stopPropagation();
              document.getElementById('file-input').click();
            }}
            disabled={isUploading}
          >
            Browse Files
          </Button>
        </Box>
        
        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}
        
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {onBack && (
            <Button
              variant="outlined"
              onClick={onBack}
              disabled={isUploading}
            >
              Back
            </Button>
          )}
          
          <Button
            variant="contained"
            size="large"
            onClick={handleUpload}
            disabled={!file || isUploading}
            startIcon={isUploading ? <CircularProgress size={20} /> : null}
            sx={{ ml: 'auto' }}
          >
            {isUploading ? 'Uploading...' : 'Upload & Continue'}
          </Button>
        </Box>
        
        <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
          <strong>Note:</strong> After uploading, you'll be asked to mark the four corners 
          of the tennis court in the following order:
          <ol>
            <li>Top Left</li>
            <li>Top Right</li>
            <li>Bottom Right</li>
            <li>Bottom Left</li>
          </ol>
        </Typography>
      </Paper>
    </Box>
  );
};

export default Upload;