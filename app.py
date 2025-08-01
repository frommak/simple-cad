import cadquery as cq
from flask import Flask, send_file, render_template, request, jsonify
import os
from cadquery import exporters

app = Flask(__name__)

MODEL_DIR = "static/models"
MODEL_STATE_FILE = os.path.join(MODEL_DIR, "model.step")
MODEL_VIEW_FILE = os.path.join(MODEL_DIR, "model.gltf")
os.makedirs(MODEL_DIR, exist_ok=True)

# Base model state
current_model = None

def get_current_model():
    """Loads the model from the STEP file if it exists."""
    if os.path.exists(MODEL_STATE_FILE):
        return cq.importers.importStep(MODEL_STATE_FILE)
    return None

def save_model(model):
    """Saves the model to STEP and exports it to GLTF for viewing."""
    global current_model
    current_model = model
    # Save the master state
    model.val().exportStep(MODEL_STATE_FILE)
    # Export for viewing
    exporters.export(model, MODEL_VIEW_FILE)


@app.route('/')
def index():
    """Serve the main HTML page."""
    # Create a default box if no model exists
    if not os.path.exists(MODEL_STATE_FILE):
        base_model = cq.Workplane("XY").box(1, 1, 1, centered=(True, True, False)) # Start with a small base
        save_model(base_model)
    return render_template('index.html')

@app.route('/model.gltf')
def get_model_gltf():
    """Return the current GLTF model file."""
    if not os.path.exists(MODEL_VIEW_FILE):
        return "Model not found.", 404
    return send_file(MODEL_VIEW_FILE)

@app.route('/extrude', methods=['POST'])
def extrude_sketch():
    data = request.json
    sketch_lines = data.get('lines')

    if not sketch_lines:
        return jsonify({"status": "error", "message": "No lines provided"}), 400

    # For this simple app, we make a huge assumption:
    # The 2D canvas coordinates map directly to the XY plane in 3D space.
    # We also need to scale them down.
    # A real app would need to unproject screen coords onto a selected 3D plane.
    scale = 0.05

    try:
        # Start a new sketch
        sketch = cq.Workplane("XY")

        # Move to the start of the first line
        start_point = sketch_lines[0][0]
        sketch = sketch.moveTo(start_point['x'] * scale, -start_point['y'] * scale)

        # Draw the lines
        for line in sketch_lines:
            end_point = line[1]
            sketch = sketch.lineTo(end_point['x'] * scale, -end_point['y'] * scale)

        # Close the wire to form a face
        sketch = sketch.close()

        # Extrude the face
        extruded_shape = sketch.extrude(10) # Fixed extrusion distance

        # Load the current model and add the new shape
        base_model = get_current_model()
        if base_model:
            new_model = base_model.union(extruded_shape)
        else:
            new_model = extruded_shape

        # Save the new model state
        save_model(new_model)

        return jsonify({"status": "success"})

    except Exception as e:
        print(f"Error during extrusion: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500


if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
