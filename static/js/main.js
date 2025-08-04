import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

// Global variables for the 3D scene
let camera, scene, renderer, controls, raycaster, planeHelper;
const mouse = new THREE.Vector2();
let selectedPlane = null;

// Global variables for the 2D sketching
let sketchCanvas, sketchCtx, sketchMode = false, planeSelectionMode = false, drawing = false;
let currentLine = [], sketchLines = [];
let snappedPoint = null;
const snapRadius = 10; // Proximity to snap in pixels

init();
animate();

/**
 * Initializes the entire application.
 */
function init() {
    console.log("Initializing application...");
    const viewerContainer = document.getElementById('viewer-container');
    sketchCanvas = document.getElementById('sketch-canvas');
    sketchCtx = sketchCanvas.getContext('2d');
    const sketchBtn = document.getElementById('sketch-btn');
    const lineBtn = document.getElementById('line-btn');
    const extrudeBtn = document.getElementById('extrude-btn');

    sketchCanvas.width = window.innerWidth;
    sketchCanvas.height = window.innerHeight;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdddddd);
    camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(20, 20, 20);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    viewerContainer.appendChild(renderer.domElement);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.update();
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
    directionalLight.position.set(10, 20, 5);
    scene.add(directionalLight);
    raycaster = new THREE.Raycaster();

    loadModel();

    sketchBtn.addEventListener('click', enterPlaneSelectionMode);
    lineBtn.addEventListener('click', () => {});
    extrudeBtn.addEventListener('click', extrude);
    renderer.domElement.addEventListener('click', onDocumentMouseClick, false);
    sketchCanvas.addEventListener('mousedown', onMouseDown);
    sketchCanvas.addEventListener('mousemove', onMouseMove);
    window.addEventListener('resize', onWindowResize, false);
    console.log("Initialization complete.");
}

/**
 * Sends the current sketch data to the backend for extrusion.
 */
function extrude() {
    if (sketchLines.length === 0) {
        alert("Sketch is empty. Draw some lines first.");
        return;
    }

    const extrudeLength = document.getElementById('extrude-length').value;
    const extrudeType = document.getElementById('extrude-type').value;

    const payload = {
        lines: sketchLines.map(line => [line[0].toArray(), line[1].toArray()]),
        extrude_length: parseFloat(extrudeLength),
        extrude_type: extrudeType,
    };

    if (selectedPlane) {
        payload.plane_normal = selectedPlane.normal.toArray();
        // A point on the plane can be found by multiplying the normal by the constant
        const planeOrigin = selectedPlane.normal.clone().multiplyScalar(-selectedPlane.constant);
        payload.plane_origin = planeOrigin.toArray();
    }

    console.log(`Sending sketch with ${sketchLines.length} lines to backend for extrusion.`);
    fetch('/extrude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    })
    .then(response => response.json())
    .then(data => {
        if (data.status === 'success') {
            console.info("Extrusion successful.");
            exitSketchMode();
            loadModel();
        } else {
            console.error('Extrusion failed:', data.message);
            alert('Extrusion failed: ' + data.message);
        }
    })
    .catch(error => {
        console.error('Error during extrusion request:', error);
        alert('An error occurred during extrusion.');
    });
}

/**
 * Loads the 3D model from the backend.
 */
function loadModel() {
    const modelPath = `/static/models/model.stl?t=${new Date().getTime()}`;
    console.log(`Attempting to load model from ${modelPath}...`);
    const existingModel = scene.getObjectByName("current_model");
    if (existingModel) {
        console.log("Removing existing model from scene.");
        scene.remove(existingModel);
    }

    const loader = new STLLoader();
    loader.load(modelPath, (geometry) => {
        console.info("Model loaded successfully.");
        const material = new THREE.MeshPhongMaterial({ color: 0xAAAAAA, specular: 0x111111, shininess: 200 });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = "current_model";
        scene.add(mesh);

        // Create edges geometry with a threshold for sharp edges
        const edges = new THREE.EdgesGeometry( geometry, 20 ); // 20-degree angle threshold
        const lineMaterial = new THREE.LineBasicMaterial( { color: 0x000000, linewidth: 1.0 } );
        const line = new THREE.LineSegments( edges, lineMaterial );
        scene.add( line );
    }, undefined, ( error ) =>
    {
        console.error('An error happened while loading the model:', error);
    });
}

function enterPlaneSelectionMode() {
    planeSelectionMode = true;
    const sketchBtn = document.getElementById('sketch-btn');
    sketchBtn.textContent = 'Cancel Selection';
    sketchBtn.removeEventListener('click', enterPlaneSelectionMode);
    sketchBtn.addEventListener('click', cancelPlaneSelection);
    controls.enabled = true; // Keep controls enabled for selecting a plane
}

function cancelPlaneSelection() {
    planeSelectionMode = false;
    const sketchBtn = document.getElementById('sketch-btn');
    sketchBtn.textContent = 'New Sketch';
    sketchBtn.removeEventListener('click', cancelPlaneSelection);
    sketchBtn.addEventListener('click', enterPlaneSelectionMode);
    if (planeHelper) {
        scene.remove(planeHelper);
        planeHelper = null;
    }
}

function onDocumentMouseClick(event) {
    if (!planeSelectionMode) return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);

    const model = scene.getObjectByName("current_model");
    if (!model) return;

    const intersects = raycaster.intersectObject(model);

    if (intersects.length > 0) {
        const intersection = intersects[0];
        const face = intersection.face;
        const point = intersection.point;

        // The normal is in local space, so we transform it to world space.
        const normal = face.normal.clone().transformDirection(model.matrixWorld).normalize();

        selectedPlane = new THREE.Plane();
        selectedPlane.setFromNormalAndCoplanarPoint(normal, point);

        console.log("Selected a plane:", selectedPlane);
        planeSelectionMode = false;

        if (planeHelper) scene.remove(planeHelper);
        planeHelper = new THREE.PlaneHelper(selectedPlane, 5, 0xff0000);
        scene.add(planeHelper);

        enterSketchMode();
    }
}

/**
 * Toggles between the 3D view and the 2D sketch mode.
 */
function enterSketchMode() {
    sketchMode = true;
    console.log(`Entering sketch mode.`);
    sketchCanvas.style.display = 'block';
    document.getElementById('line-btn').style.display = 'inline-block';
    document.getElementById('extrude-options').style.display = 'inline-block';
    const sketchBtn = document.getElementById('sketch-btn');
    sketchBtn.textContent = 'Finish Sketch';
    sketchBtn.removeEventListener('click', cancelPlaneSelection);
    sketchBtn.addEventListener('click', exitSketchMode);
    controls.enabled = false;
    sketchLines = [];
    currentLine = [];
    drawSketch();
}

function exitSketchMode() {
    sketchMode = false;
    console.log(`Exiting sketch mode.`);
    sketchCanvas.style.display = 'none';
    document.getElementById('line-btn').style.display = 'none';
    document.getElementById('extrude-options').style.display = 'none';
    const sketchBtn = document.getElementById('sketch-btn');
    sketchBtn.textContent = 'New Sketch';
    sketchBtn.removeEventListener('click', exitSketchMode);
    sketchBtn.addEventListener('click', enterPlaneSelectionMode);
    controls.enabled = true;

    if (planeHelper) {
        scene.remove(planeHelper);
        planeHelper = null;
    }
    selectedPlane = null;
}

function get3DPoint(event) {
    if (!selectedPlane) return null;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);

    const intersectionPoint = new THREE.Vector3();
    raycaster.ray.intersectPlane(selectedPlane, intersectionPoint);
    return intersectionPoint;
}


/**
 * Handles the mouse down event for drawing on the sketch canvas.
 */
function onMouseDown(event) {
    if (!sketchMode) return;
    let point = get3DPoint(event);
    if (!point) return;

    if (snappedPoint) {
        console.log("Using snapped point:", snappedPoint);
        point = snappedPoint;
    }

    if (!drawing) {
        drawing = true;
        currentLine.push(point);
    } else {
        drawing = false;
        currentLine.push(point);
        sketchLines.push([...currentLine]);
        console.log(`Finished line. Total lines: ${sketchLines.length}`);
        currentLine = [];
    }
    onMouseMove(event); // To update snap point for next line
    drawSketch();
}

/**
 * Handles the mouse move event for drawing and snapping.
 */
function onMouseMove(event) {
    if (!sketchMode) return;
    const currentPos = get3DPoint(event);
    if (!currentPos) return;

    let oldSnap = snappedPoint;
    snappedPoint = null;
    const snapRadius3D = 0.5; // Snap radius in 3D world units

    for (const line of sketchLines) {
        for (const point of line) {
            if (point.distanceTo(currentPos) < snapRadius3D) {
                snappedPoint = point;
                break;
            }
        }
        if (snappedPoint) break;
    }

    if (snappedPoint && !oldSnap) console.log("Snap acquired.");
    if (!snappedPoint && oldSnap) console.log("Snap released.");

    if (drawing) {
        drawSketch(snappedPoint || currentPos);
    } else {
        drawSketch(); // Redraw to show snap points
    }
}

function projectTo2D(point3D) {
    const p = point3D.clone().project(camera);
    const x = (p.x + 1) / 2 * sketchCanvas.width;
    const y = -(p.y - 1) / 2 * sketchCanvas.height;
    return { x, y };
}

/**
 * Clears and redraws the entire 2D sketch on the canvas.
 */
function drawSketch(tempPoint) {
    sketchCtx.clearRect(0, 0, sketchCanvas.width, sketchCanvas.height);
    sketchCtx.strokeStyle = 'blue';
    sketchCtx.lineWidth = 2;

    for (const line of sketchLines) {
        const p1 = projectTo2D(line[0]);
        const p2 = projectTo2D(line[1]);
        sketchCtx.beginPath();
        sketchCtx.moveTo(p1.x, p1.y);
        sketchCtx.lineTo(p2.x, p2.y);
        sketchCtx.stroke();
    }

    if (currentLine.length > 0) {
        const p1 = projectTo2D(currentLine[0]);
        sketchCtx.beginPath();
        sketchCtx.moveTo(p1.x, p1.y);
        const endPoint = tempPoint || currentLine[1];
        if (endPoint) {
            const p2 = projectTo2D(endPoint);
            sketchCtx.lineTo(p2.x, p2.y);
        }
        sketchCtx.stroke();
    }

    if (snappedPoint) {
        const p = projectTo2D(snappedPoint);
        sketchCtx.fillStyle = 'red';
        sketchCtx.beginPath();
        sketchCtx.arc(p.x, p.y, snapRadius / 2, 0, 2 * Math.PI);
        sketchCtx.fill();
    }
}

/**
 * Handles the window resize event.
 */
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    sketchCanvas.width = window.innerWidth;
    sketchCanvas.height = window.innerHeight;
    if (sketchMode) {
        drawSketch();
    }
}

/**
 * The main animation loop.
 */
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
