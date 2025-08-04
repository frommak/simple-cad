"""
A simple 3D CAD web application built with Flask and CadQuery.

This application provides a web interface to create and modify simple 3D models.
It allows users to draw 2D sketches and extrude them to create 3D shapes.
"""
import traceback
import cadquery as cq
from flask import Flask, send_file, render_template, request, jsonify
import os
from cadquery import exporters

app = Flask(__name__)

MODEL_DIR = "static/models"
MODEL_STATE_FILE = os.path.join(MODEL_DIR, "model.step")
MODEL_VIEW_FILE = os.path.join(MODEL_DIR, "model.gltf")
os.makedirs(MODEL_DIR, exist_ok=True)

def get_current_model():
    """Loads the current 3D model from the STEP file if it exists."""
    if os.path.exists(MODEL_STATE_FILE):
        return cq.importers.importStep(MODEL_STATE_FILE)
    return None

def save_model(model):
    """
    Saves the given CadQuery model to a STEP file for state persistence
    and exports it to a GLTF file for web viewing.
    """
    # Save the master state for future operations
    model.val().exportStep(MODEL_STATE_FILE)
    # Export a viewable format for the frontend
    exporters.export(model, MODEL_VIEW_FILE, exportType='GLTF')


@app.route('/')
def index():
    """
    Serves the main HTML page.
    Also creates a default base model if one doesn't already exist.
    """
    if not os.path.exists(MODEL_STATE_FILE):
        base_model = cq.Workplane("XY").box(1, 1, 1, centered=(True, True, False))
        save_model(base_model)
    return render_template('index.html')

@app.route('/model.gltf')
def get_model_gltf():
    """Provides the current 3D model in GLTF format for the frontend viewer."""
    if not os.path.exists(MODEL_VIEW_FILE):
        return "Model not found.", 404
    return send_file(MODEL_VIEW_FILE)

@app.route('/extrude', methods=['POST'])
def extrude_sketch():
    """
    Handles the extrusion of a 2D sketch sent from the frontend.

    Expects a JSON payload with a 'lines' key, which is a list of
    line segments. It processes these lines to create a 2D sketch,
    extrudes it to a fixed height, and unions it with the current model.
    """
    data = request.json
    sketch_lines = data.get('lines')

    if not sketch_lines:
        return jsonify({"status": "error", "message": "No lines provided"}), 400

    # NOTE: This is a major simplification. It maps 2D screen coordinates
    # directly to the XY plane in 3D space with a fixed scaling factor.
    # A robust application would require unprojecting screen coordinates
    # onto a user-selected 3D plane.
    scale = 0.05

    try:
        sketch = cq.Workplane("XY")

        start_point = sketch_lines[0][0]
        sketch = sketch.moveTo(start_point['x'] * scale, -start_point['y'] * scale)

        for line in sketch_lines:
            end_point = line[1]
            sketch = sketch.lineTo(end_point['x'] * scale, -end_point['y'] * scale)

        sketch = sketch.close()

        extruded_shape = sketch.extrude(10)

        base_model = get_current_model()
        if base_model:
            new_model = base_model.union(extruded_shape)
        else:
            new_model = extruded_shape

        save_model(new_model)

        return jsonify({"status": "success"})

    except Exception as e:
        print(f"Error during extrusion: {e}")
        traceback.print_exc()
        return jsonify({"status": "error", "message": str(e)}), 500


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
