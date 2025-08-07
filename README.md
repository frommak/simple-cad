# Simple Web-Based 3D CAD Tool

This project is a simple, web-based 3D Computer-Aided Design (CAD) tool built with Flask and CadQuery. It provides a user-friendly interface in the browser to create and modify 3D models.

## Features

- **3D Model Viewer:** View 3D models (STL format) directly in the browser.
- **Interactive Sketching:**
  - Create new sketches on any flat face of an existing model.
  - 2D sketching interface with line drawing and point snapping.
- **Parametric Extrusions:**
  - **Additive Extrude:** Add material to the model by extruding a sketch.
  - **Subtractive Extrude (Cut):** Remove material from the model by extruding a sketch.
  - **Interactive Length:** Use a slider to define the extrusion length dynamically.
- **Persistent Storage:** The model state is saved on the server, so your work is not lost between sessions.

## Getting Started

Follow these instructions to set up and run the application on your local machine.

### Prerequisites

- Python 3.x
- pip (Python package installer)

### Installation

1.  **Clone the repository:**
    ```bash
    git clone <repository-url>
    cd <repository-directory>
    ```

2.  **Create and activate a virtual environment (recommended):**
    ```bash
    python3 -m venv venv
    source venv/bin/activate
    # On Windows, use: venv\Scripts\activate
    ```

3.  **Install the dependencies:**
    ```bash
    pip install -r requirements.txt
    ```

### Running the Application

1.  **Start the Flask server:**
    ```bash
    python3 app.py
    ```

2.  **Open the application in your browser:**
    Navigate to `http://127.0.0.1:5000`

The application will start with a default 1x1x1 cube. You can now use the "New Sketch" button to select a face and start modeling.
