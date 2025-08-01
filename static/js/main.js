import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let camera, scene, renderer, controls;
let sketchCanvas, sketchCtx, sketchMode = false, drawing = false;
let currentLine = [], sketchLines = [];

init();
animate();

function init() {
    // DOM Elements
    const viewerContainer = document.getElementById('viewer-container');
    sketchCanvas = document.getElementById('sketch-canvas');
    sketchCtx = sketchCanvas.getContext('2d');
    const sketchBtn = document.getElementById('sketch-btn');
    const lineBtn = document.getElementById('line-btn');
    const extrudeBtn = document.getElementById('extrude-btn');

    // Setup sketch canvas
    sketchCanvas.width = window.innerWidth;
    sketchCanvas.height = window.innerHeight;

    // --- 3D Setup ---
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdddddd);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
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

    loadModel();

    // --- UI Listeners ---
    sketchBtn.addEventListener('click', toggleSketchMode);
    lineBtn.addEventListener('click', () => { /* For now, line is default */ });
    extrudeBtn.addEventListener('click', extrude);
    sketchCanvas.addEventListener('mousedown', onMouseDown);
    sketchCanvas.addEventListener('mousemove', onMouseMove);
    window.addEventListener('resize', onWindowResize, false);
}

function extrude() {
    if (sketchLines.length === 0) {
        alert("Sketch is empty. Draw some lines first.");
        return;
    }

    fetch('/extrude', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ lines: sketchLines }),
    })
    .then(response => response.json())
    .then(data => {
        if (data.status === 'success') {
            console.log('Extrusion successful');
            // Exit sketch mode and reload the model
            toggleSketchMode();
            loadModel();
        } else {
            console.error('Extrusion failed:', data.message);
            alert('Extrusion failed: ' + data.message);
        }
    })
    .catch((error) => {
        console.error('Error:', error);
        alert('An error occurred during extrusion.');
    });
}

function loadModel() {
    // Clear existing model
    const existingModel = scene.getObjectByName("current_model");
    if (existingModel) {
        scene.remove(existingModel);
    }

    const loader = new GLTFLoader();
    loader.load(`/model.gltf?t=${new Date().getTime()}`, (gltf) => { // Cache busting
        gltf.scene.name = "current_model";
        scene.add(gltf.scene);
    }, undefined, (error) => {
        console.error('An error happened while loading the model:', error);
    });
}

function toggleSketchMode() {
    sketchMode = !sketchMode;
    if (sketchMode) {
        sketchCanvas.style.display = 'block';
        document.getElementById('line-btn').style.display = 'inline-block';
        document.getElementById('extrude-btn').style.display = 'inline-block';
        document.getElementById('sketch-btn').textContent = 'Finish Sketch';
        controls.enabled = false;
        // Reset sketch
        sketchLines = [];
        currentLine = [];
        drawSketch();
    } else {
        sketchCanvas.style.display = 'none';
        document.getElementById('line-btn').style.display = 'none';
        document.getElementById('extrude-btn').style.display = 'none';
        document.getElementById('sketch-btn').textContent = 'New Sketch';
        controls.enabled = true;
    }
}

function onMouseDown(event) {
    if (!sketchMode) return;
    const point = { x: event.clientX, y: event.clientY };

    if (!drawing) {
        drawing = true;
        currentLine.push(point);
    } else {
        drawing = false;
        currentLine.push(point);
        sketchLines.push([...currentLine]);
        currentLine = [];
    }
    drawSketch();
}

function onMouseMove(event) {
    if (!sketchMode || !drawing) return;
    const point = { x: event.clientX, y: event.clientY };
    drawSketch(point); // Draw with a temporary endpoint for rubber-banding
}

function drawSketch(tempPoint) {
    sketchCtx.clearRect(0, 0, sketchCanvas.width, sketchCanvas.height);
    sketchCtx.strokeStyle = 'blue';
    sketchCtx.lineWidth = 2;

    // Draw completed lines
    for (const line of sketchLines) {
        sketchCtx.beginPath();
        sketchCtx.moveTo(line[0].x, line[0].y);
        sketchCtx.lineTo(line[1].x, line[1].y);
        sketchCtx.stroke();
    }

    // Draw the line currently being created
    if (currentLine.length > 0) {
        sketchCtx.beginPath();
        sketchCtx.moveTo(currentLine[0].x, currentLine[0].y);
        const endPoint = tempPoint || currentLine[1];
        if (endPoint) {
            sketchCtx.lineTo(endPoint.x, endPoint.y);
        }
        sketchCtx.stroke();
    }
}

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

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
