import cv2
import json
import os

def extract_first_frame(video_path, output_path):
    """Simple function that always returns True for now"""
    print(f"[UTILS] extract_first_frame called: {video_path}")
    
    try:
        # Try to extract frame
        cap = cv2.VideoCapture(video_path)
        if cap.isOpened():
            ret, frame = cap.read()
            if ret:
                # Resize and save
                frame = cv2.resize(frame, (800, 450))
                cv2.imwrite(output_path, frame)
                cap.release()
                return True
        cap.release()
    except:
        pass
    
    # If anything fails, create a dummy image
    import numpy as np
    dummy = np.zeros((450, 800, 3), dtype=np.uint8)
    cv2.putText(dummy, "VIDEO UPLOADED", (250, 225),
               cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
    cv2.imwrite(output_path, dummy)
    return True

def run_court_marking(video_path, corners, output_dir):
    """Simple function that creates a basic config"""
    print(f"[UTILS] run_court_marking called")
    
    config = {
        "video_path": video_path,
        "points": corners
    }
    
    config_path = os.path.join(output_dir, "court_config.json")
    with open(config_path, 'w') as f:
        json.dump(config, f, indent=2)
    
    return config_path

def run_ball_tracker(video_path, court_config_path, output_path):
    """Simple function that always returns True for now"""
    print(f"[UTILS] run_ball_tracker called")
    
    # Just copy the input video as output for now
    import shutil
    try:
        shutil.copy2(video_path, output_path)
        return True
    except:
        # Create a dummy output file
        with open(output_path, 'w') as f:
            f.write("Dummy output - ball tracking would go here")
        return True