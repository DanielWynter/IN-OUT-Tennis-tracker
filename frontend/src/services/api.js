import axios from 'axios';

const API_BASE_URL = '/api';

const api = {
  // Health check
  checkHealth: () => axios.get(`${API_BASE_URL}/health`),
  
  // Upload video
  uploadVideo: (file) => {
    const formData = new FormData();
    formData.append('video', file);
    
    console.log('📤 Uploading file:', file.name, file.size, file.type);
    
    return axios.post(`${API_BASE_URL}/upload`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      // Increase timeout for large files
      timeout: 300000, // 5 minutes
      onUploadProgress: (progressEvent) => {
        const percentCompleted = Math.round(
          (progressEvent.loaded * 100) / progressEvent.total
        );
        console.log(`Upload progress: ${percentCompleted}%`);
      }
    });
  },
  
  // Get preview image
  getPreview: (sessionId) => `${API_BASE_URL}/session/${sessionId}/preview`,
  
  // Save marked corners
  saveCorners: (sessionId, corners) => 
    axios.post(`${API_BASE_URL}/session/${sessionId}/mark-corners`, { corners }),
  
  // Process video
  processVideo: (sessionId) => 
    axios.post(`${API_BASE_URL}/session/${sessionId}/process`),
  
  // Get result video (LEGACY - may not work)
  getResultVideo: (sessionId) => `${API_BASE_URL}/results/${sessionId}/video`,
  
  // Get processed video (NEW - from uploads directory)
  getProcessedVideo: (sessionId) => `${API_BASE_URL}/session/${sessionId}/processed-video`,
  
  // Get session status
  getSessionStatus: (sessionId) => 
    axios.get(`${API_BASE_URL}/session/${sessionId}/status`),
  
  // Utility: Generate processed video URL with cache busting
  getProcessedVideoUrl: (sessionId, useCacheBusting = false) => {
    const baseUrl = `/api/session/${sessionId}/processed-video`;
    if (useCacheBusting) {
      return `${baseUrl}?t=${Date.now()}`;
    }
    return baseUrl; // Por defecto, sin cache busting
  },
  
  // Utility: Generate result video URL (legacy) with cache busting
  getResultVideoUrl: (sessionId) => {
    const baseUrl = api.getResultVideo(sessionId);
    return `${baseUrl}?t=${Date.now()}`;
  },
  
  // Utility: Check if video is ready to view
  isVideoReady: async (sessionId) => {
    try {
      const response = await api.getSessionStatus(sessionId);
      const data = response.data;
      
      // Check multiple conditions for video readiness
      return data.processed || 
             (data.processing_completed && data.processing_success) ||
             (data.processing_completed && data.processed_video_url);
    } catch (error) {
      console.error('Error checking video readiness:', error);
      return false;
    }
  },
  
  // Utility: Get best available video URL
  getBestVideoUrl: async (sessionId) => {
    try {
      const status = await api.getSessionStatus(sessionId);
    
      // Priority 1: Use processed_video_url from status if available
      if (status.data.processed_video_url) {
        return status.data.processed_video_url.split('?')[0]; // Sin timestamp
      }
    
      // Priority 2: Try processed video endpoint SIN cache busting
      if (status.data.processed || status.data.processing_completed) {
        return `/api/session/${sessionId}/processed-video`;
      }
    
      return null;
    
    } catch (error) {
      console.error('Error getting video URL:', error);
      return `/api/session/${sessionId}/processed-video`;
    }
  },
  
  // Utility: Download processed video
  downloadVideo: (sessionId, filename = null) => {
    const defaultName = `tennis_analysis_${sessionId}.mp4`;
    const downloadName = filename || defaultName;
    const videoUrl = api.getProcessedVideoUrl(sessionId);
    
    return axios({
      url: videoUrl,
      method: 'GET',
      responseType: 'blob', // Important for file downloads
    }).then(response => {
      // Create blob link to download
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', downloadName);
      document.body.appendChild(link);
      link.click();
      
      // Clean up
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      return { success: true, filename: downloadName };
    });
  }
};

// Add request interceptor for debugging
axios.interceptors.request.use(
  config => {
    console.log(`🌐 API Request: ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  },
  error => {
    console.error('❌ API Request Error:', error);
    return Promise.reject(error);
  }
);

// Add response interceptor for better error messages
axios.interceptors.response.use(
  response => {
    console.log(`✅ API Response: ${response.status} ${response.config.url}`);
    return response;
  },
  error => {
    if (error.response) {
      // The request was made and the server responded with a status code
      console.error('❌ API Error Response:', {
        status: error.response.status,
        data: error.response.data,
        url: error.response.config?.url
      });
    } else if (error.request) {
      // The request was made but no response was received
      console.error('❌ API No Response:', error.request);
    } else {
      // Something happened in setting up the request
      console.error('❌ API Request Error:', error.message);
    }
    return Promise.reject(error);
  }
);

// Add timeout configuration
axios.defaults.timeout = 60000; // 60 seconds default timeout

export default api;