"""
A simple 3D CAD web application built with Flask and CadQuery.

This application provides a web interface to create and modify simple 3D models.
It allows users to draw 2D sketches and extrude them to create 3D shapes.
"""
import cadquery as cq
from flask import Flask, send_file, render_template, request, jsonify
import os
import logging
from cadquery import exporters

# --- Basic Logging Setup ---
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

app = Flask(__name__)

MODEL_DIR = "static/models"
MODEL_STATE_FILE = os.path.join(MODEL_DIR, "model.step")
MODEL_VIEW_FILE = os.path.join(MODEL_DIR, "model.stl")
os.makedirs(MODEL_DIR, exist_ok=True)

def get_current_model():
    """Loads the current 3D model from the STEP file if it exists."""
    if os.path.exists(MODEL_STATE_FILE):
        logging.info(f"Loading existing model from {MODEL_STATE_FILE}")
        return cq.importers.importStep(MODEL_STATE_FILE)
    logging.info("No existing model found.")
    return None

def save_model(model):
    """
    Saves the given CadQuery model to a STEP file for state persistence
    and exports it to a Three.js JSON file for web viewing.
    """
    logging.info(f"Saving model state to {MODEL_STATE_FILE}")
    model.val().exportStep(MODEL_STATE_FILE)

    logging.info(f"Exporting viewable model to {MODEL_VIEW_FILE}")
    exporters.export(
        model,
        MODEL_VIEW_FILE,
        exportType=exporters.ExportTypes.STL
    )
    logging.info("Save and export complete.")


@app.route('/')
def index():
    """
    Serves the main HTML page.
    Also creates a default base model if one doesn't already exist.
    """
    if not os.path.exists(MODEL_STATE_FILE):
        logging.info("Creating default base model.")
        base_model = cq.Workplane("XY").box(25, 1, 25, centered=(True, False, True))
        save_model(base_model)
    return render_template('index.html')

@app.route('/extrude', methods=['POST'])
def extrude_sketch():
    """
    Handles the extrusion of a 2D sketch sent from the frontend.
    """
    logging.info("Received request to /extrude")
    data = request.json
    sketch_lines = data.get('lines')
    plane_origin = data.get('plane_origin')
    plane_normal = data.get('plane_normal')
    extrude_length = data.get('extrude_length', 10)
    extrude_type = data.get('extrude_type', 'add')

    if not sketch_lines:
        logging.warning("Extrude request received with no lines.")
        return jsonify({"status": "error", "message": "No lines provided"}), 400

    logging.info(f"Processing sketch with {len(sketch_lines)} lines.")

    try:
        if plane_origin and plane_normal:
            plane = cq.Plane(origin=plane_origin, normal=plane_normal)
            sketch = cq.Workplane(plane)
        else:
            sketch = cq.Workplane("XY")

        # Convert 3D world coordinates to local 2D plane coordinates
        local_coords = [sketch.plane.toLocalCoords(cq.Vector(p)) for line in sketch_lines for p in line]

        sketch = sketch.moveTo(local_coords[0].x, local_coords[0].y)
        for i in range(1, len(local_coords)):
            # Each line segment is two points
            if i % 2 != 0:
                sketch = sketch.lineTo(local_coords[i].x, local_coords[i].y)

        sketch = sketch.close()

        extruded_shape = sketch.extrude(
            extrude_length if extrude_type == "add" else -extrude_length
        )

        base_model = get_current_model()

        if base_model:
            if extrude_type == 'add':
                logging.info("Unioning new shape with existing model.")
                new_model = base_model.union(extruded_shape)
            elif extrude_type == 'cut':
                logging.info("Cutting shape from existing model.")
                new_model = base_model.cut(extruded_shape)
            else:
                raise ValueError(f"Unknown extrude_type: {extrude_type}")
        else:
            logging.info("Creating new model from extruded shape.")
            new_model = extruded_shape

        save_model(new_model)
        logging.info("Successfully extruded and saved new model.")
        return jsonify({"status": "success"})

    except Exception as e:
        logging.error(f"Error during extrusion: {e}", exc_info=True)
        return jsonify({"status": "error", "message": str(e)}), 500


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
