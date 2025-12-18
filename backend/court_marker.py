import cv2
import json
import numpy as np
import os
import sys

def compute_destination_size(pts):
    """Calculate size of warped image from 4 corner points"""
    (tl, tr, br, bl) = pts
    width_top = np.linalg.norm(tr - tl)
    width_bottom = np.linalg.norm(br - bl)
    max_width = int(max(width_top, width_bottom))
    
    height_left = np.linalg.norm(bl - tl)
    height_right = np.linalg.norm(br - tr)
    max_height = int(max(height_left, height_right))
    
    return max_width, max_height

def main():
    """Main function to mark court corners manually"""
    clicked_points = []
    frame_for_clicks = None
    
    def mouse_callback(event, x, y, flags, param):
        nonlocal clicked_points, frame_for_clicks
        if event == cv2.EVENT_LBUTTONDOWN and len(clicked_points) < 4:
            clicked_points.append((x, y))
            cv2.circle(frame_for_clicks, (x, y), 5, (0, 0, 255), -1)
            cv2.putText(
                frame_for_clicks,
                str(len(clicked_points)),
                (x + 10, y - 10),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (0, 0, 255),
                2
            )
            cv2.imshow("Select 4 court points", frame_for_clicks)
    
    # Get video path from command line argument or use default
    if len(sys.argv) > 1:
        VIDEO_PATH = sys.argv[1]
        print(f"Using video from argument: {VIDEO_PATH}")
    else:
        # Try to find the latest uploaded video
        uploads_dir = "/Users/danieledenwynter/Documents/tennis-ball-tracker/uploads"
        if os.path.exists(uploads_dir):
            sessions = [d for d in os.listdir(uploads_dir) 
                       if os.path.isdir(os.path.join(uploads_dir, d))]
            if sessions:
                latest_session = sessions[-1]
                session_dir = os.path.join(uploads_dir, latest_session)
                # Find any video file
                video_files = [f for f in os.listdir(session_dir) 
                             if f.lower().endswith(('.mp4', '.avi', '.mov', '.mkv'))]
                if video_files:
                    VIDEO_PATH = os.path.join(session_dir, video_files[0])
                    print(f"Using latest session video: {VIDEO_PATH}")
                else:
                    print("No video file found in latest session")
                    return
            else:
                print("No sessions found in uploads directory")
                return
        else:
            print("Uploads directory not found")
            return
    
    OUTPUT_JSON = "/Users/danieledenwynter/Documents/tennis-ball-tracker/backend/court_config.json"
    
    # Load video
    if not os.path.exists(VIDEO_PATH):
        print(f"Video not found at: {VIDEO_PATH}")
        return

    cap = cv2.VideoCapture(VIDEO_PATH)
    if not cap.isOpened():
        print("Error: Could not open video.")
        return

    ret, frame = cap.read()
    cap.release()
    if not ret:
        print("Error: Could not read first frame from video.")
        return

    frame_for_clicks = frame.copy()
    original_frame = frame.copy()

    cv2.namedWindow("Select 4 court points")
    cv2.setMouseCallback("Select 4 court points", mouse_callback)

    print("Click 4 points on the court in this order:")
    print("1) top-left  2) top-right  3) bottom-right  4) bottom-left")
    print("Press 'r' to reset points, 'q' to quit without saving.")

    while True:
        cv2.imshow("Select 4 court points", frame_for_clicks)
        key = cv2.waitKey(1) & 0xFF

        if key == ord('q'):
            print("Quit without saving.")
            cv2.destroyAllWindows()
            return

        if key == ord('r'):
            print("Resetting points.")
            clicked_points = []
            frame_for_clicks = original_frame.copy()

        if len(clicked_points) == 4:
            break

    cv2.destroyWindow("Select 4 court points")

    # Process points
    pts_src = np.array(clicked_points, dtype=np.float32)
    width, height = compute_destination_size(pts_src)
    pts_dst = np.array([
        [0, 0],
        [width - 1, 0],
        [width - 1, height - 1],
        [0, height - 1]
    ], dtype=np.float32)

    # Save to JSON
    config_data = {
        "video_path": VIDEO_PATH,
        "frame_width": int(frame.shape[1]),
        "frame_height": int(frame.shape[0]),
        "points": [
            {"x": float(p[0]), "y": float(p[1])}
            for p in clicked_points
        ],
        "destination_width": int(width),
        "destination_height": int(height),
        "perspective_transform": {
            "src_points": pts_src.tolist(),
            "dst_points": pts_dst.tolist()
        }
    }

    with open(OUTPUT_JSON, "w") as f:
        json.dump(config_data, f, indent=2)

    print(f"Saved court configuration to: {OUTPUT_JSON}")
    print("Source points:", clicked_points)
    print(f"Destination size: {width}x{height}")

    # Show result
    M = cv2.getPerspectiveTransform(pts_src, pts_dst)
    warped = cv2.warpPerspective(frame, M, (width, height))

    cv2.imshow("Original Frame", frame)
    cv2.imshow("Top-Down Court View", warped)
    
    print("Press any key to exit...")
    cv2.waitKey(0)
    cv2.destroyAllWindows()

if __name__ == "__main__":
    main()