// --- Get canvas and context ---
const canvas = document.getElementById('graphCanvas');
const ctx = canvas.getContext('2d');

canvas.width = 800;
canvas.height = 544;

// --- Graph state variables ---
let nodes = [];
let edges = [];
let isDirected = false;

// --- Visualization constants ---
const componentColors = ['#ff6347', '#4682b4', '#32cd32', '#ffc40c', '#9370db', '#00ced1', '#ffa500'];
const NODE_RADIUS = 15;
const DEFAULT_COLOR = '#ccc';
const VISITING_COLOR = '#ffff00'; // Yellow

// --- Animation Speed Control (in milliseconds) ---
// Increase this value to slow down the traversal.
// Decrease it to speed it up.
const TRAVERSAL_SPEED_MS = 650; 

// --- Physics Simulation State ---
let simulationRunning = true;
let animationFrameId = null;

// --- Physics Constants ---
const REPULSION_STRENGTH = 40000;
const SPRING_STRENGTH = 0.1;
const IDEAL_SPRING_LENGTH = 150;
const DAMPING = 0.9;
const CENTER_GRAVITY = 0.05;

// --- Global flag for algorithm state ---
let isAlgorithmRunning = false;

// --- Get references to all controls ---
const randomUndirectedButton = document.getElementById('randomUndirected');
const randomDirectedButton = document.getElementById('randomDirected');
const runBfsButton = document.getElementById('runBFS');
const runDfsButton = document.getElementById('runDFS');
const toggleSimButton = document.getElementById('toggleSim');
const resetButton = document.getElementById('reset');
const startNodeInput = document.getElementById('startNode');

// --- Event Listeners ---
randomUndirectedButton.addEventListener('click', () => generateRandomGraph(false));
randomDirectedButton.addEventListener('click', () => generateRandomGraph(true));
runBfsButton.addEventListener('click', () => run(bfs));
runDfsButton.addEventListener('click', () => run(dfs));
resetButton.addEventListener('click', resetGraph);
toggleSimButton.addEventListener('click', toggleSimulation);


// --- Utility function for delaying animations ---
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// --- Drawing Functions ---
function drawNode(node) {
    ctx.beginPath();
    ctx.arc(node.x, node.y, NODE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = node.color;
    ctx.fill();
    ctx.strokeStyle = '#333';
    ctx.stroke();
    ctx.closePath();

    ctx.fillStyle = '#000';
    ctx.font = '14px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(node.id, node.x, node.y);
}

function drawEdge(edge) {
    const fromNode = nodes[edge.from];
    const toNode = nodes[edge.to];
    
    ctx.beginPath();
    ctx.moveTo(fromNode.x, fromNode.y);
    ctx.lineTo(toNode.x, toNode.y);
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.closePath();

    if (isDirected) {
        // Draw arrowhead for directed graphs
        const angle = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);
        ctx.save();
        ctx.translate(toNode.x, toNode.y);
        ctx.rotate(angle);
        ctx.beginPath();
        // Move back from the node center to avoid overlap
        ctx.moveTo(-NODE_RADIUS, 0); 
        ctx.lineTo(-NODE_RADIUS - 10, -5);
        ctx.lineTo(-NODE_RADIUS - 10, 5);
        ctx.closePath();
        ctx.fillStyle = '#333';
        ctx.fill();
        ctx.restore();
    }
}

function drawGraph() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    edges.forEach(drawEdge);
    nodes.forEach(drawNode);
}


// --- Graph Generation & Reset Functions ---
function generateRandomGraph(directed = false) {
    resetState();
    isDirected = directed;
    const numNodes = 10;
    const edgeProbability = 0.2;

    for (let i = 0; i < numNodes; i++) {
        nodes.push({
            id: i,
            x: canvas.width / 2 + (Math.random() - 0.5) * 50,
            y: canvas.height / 2 + (Math.random() - 0.5) * 50,
            color: DEFAULT_COLOR,
            visited: false,
            vx: 0, // velocity x
            vy: 0, // velocity y
            fx: 0, // force x
            fy: 0  // force y
        });
    }

    // Create edges
    for (let i = 0; i < numNodes; i++) {
        for (let j = i + 1; j < numNodes; j++) {
            if (Math.random() < edgeProbability) {
                edges.push({ from: i, to: j });
            }
        }
    }
    if (isDirected) {
        for (let i = 0; i < numNodes; i++) {
             for (let j = 0; j < numNodes; j++) {
                 if (i !== j && Math.random() < edgeProbability / 2) {
                     // Avoid adding duplicate edges
                     if (!edges.some(e => e.from === i && e.to === j)) {
                         edges.push({ from: i, to: j });
                     }
                 }
             }
        }
    }

    updateAdjListDisplay();
    
    if (!animationFrameId) {
        simulationRunning = true;
        toggleSimButton.textContent = "Pause Layout"; 
        startSimulation();
    }
}

function resetState() {
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }
    nodes = [];
    edges = [];
    isDirected = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    updateAdjListDisplay();
    clearTraversalLog();
}

function resetGraph() {
    nodes.forEach(node => {
        node.color = DEFAULT_COLOR;
        node.visited = false;
    });
    clearTraversalLog();
    drawGraph(); 
    
    if (!simulationRunning) {
        simulationRunning = true;
        toggleSimButton.textContent = "Pause Layout";
        startSimulation();
    }
}


// --- Simulation Functions ---

function toggleSimulation() {
    simulationRunning = !simulationRunning;
    if (simulationRunning) {
        startSimulation();
        toggleSimButton.textContent = "Pause Layout";
    } else {
        toggleSimButton.textContent = "Resume Layout";
    }
}


function startSimulation() {
    if (!simulationRunning || nodes.length === 0) {
        simulationRunning = false;
        return;
    }

    // Calculate forces
    applyForces();
    
    // Update positions
    updatePositions();
    
    // Draw the graph
    drawGraph();
    
    // Request next frame
    animationFrameId = requestAnimationFrame(startSimulation);
}

function applyForces() {
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    // Reset forces
    for (const node of nodes) {
        node.fx = 0;
        node.fy = 0;
    }

    // 1. Repulsion force (all nodes push each other)
    for (let i = 0; i < nodes.length; i++) {
        const nodeA = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
            const nodeB = nodes[j];
            
            const dx = nodeB.x - nodeA.x;
            const dy = nodeB.y - nodeA.y;
            let distSq = dx * dx + dy * dy;
            
            if (distSq < 1) distSq = 1; // Avoid division by zero
            
            const dist = Math.sqrt(distSq);
            const force = -REPULSION_STRENGTH / distSq;
            
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            
            nodeA.fx += fx;
            nodeA.fy += fy;
            nodeB.fx -= fx;
            nodeB.fy -= fy;
        }
    }

    // 2. Spring force (edges pull nodes together)
    for (const edge of edges) {
        const nodeA = nodes[edge.from];
        const nodeB = nodes[edge.to];
        
        const dx = nodeB.x - nodeA.x;
        const dy = nodeB.y - nodeA.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        
        const displacement = dist - IDEAL_SPRING_LENGTH;
        const force = SPRING_STRENGTH * displacement;
        
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        
        nodeA.fx += fx;
        nodeA.fy += fy;
        nodeB.fx -= fx;
        nodeB.fy -= fy;
    }

    // 3. Center Gravity (pulls all nodes to the center)
    for (const node of nodes) {
        const dx = centerX - node.x;
        const dy = centerY - node.y;
        node.fx += dx * CENTER_GRAVITY;
        node.fy += dy * CENTER_GRAVITY;
    }
}

function updatePositions() {
    for (const node of nodes) {
        // Apply force to velocity, with damping
        node.vx = (node.vx + node.fx) * DAMPING;
        node.vy = (node.vy + node.fy) * DAMPING;
        
        // Apply velocity to position
        node.x += node.vx;
        node.y += node.vy;
        
        // --- Boundary checking (don't let nodes escape) ---
        if (node.x < NODE_RADIUS) node.x = NODE_RADIUS;
        if (node.x > canvas.width - NODE_RADIUS) node.x = canvas.width - NODE_RADIUS;
        if (node.y < NODE_RADIUS) node.y = NODE_RADIUS;
        if (node.y > canvas.height - NODE_RADIUS) node.y = canvas.height - NODE_RADIUS;
    }
}


// --- Algorithm and UI Helper Functions ---

// Helper function to disable/enable controls
function setControlsDisabled(isDisabled) {
    randomUndirectedButton.disabled = isDisabled;
    randomDirectedButton.disabled = isDisabled;
    runBfsButton.disabled = isDisabled;
    runDfsButton.disabled = isDisabled;
    toggleSimButton.disabled = isDisabled;
    resetButton.disabled = isDisabled;
    startNodeInput.disabled = isDisabled;
}


function buildAdjList() {
    const adjList = new Array(nodes.length).fill(0).map(() => []);
    for (const edge of edges) {
        adjList[edge.from].push(edge.to);
        if (!isDirected) {
            adjList[edge.to].push(edge.from);
        }
    }
    return adjList;
}

function updateAdjListDisplay() {
    const displayElement = document.getElementById('adj-list-display');
    if (nodes.length === 0) {
        displayElement.textContent = "No graph generated.";
        return;
    }
    const adjList = buildAdjList();
    let displayText = "";
    adjList.forEach((neighbors, node) => {
        const neighborString = neighbors.length > 0 ? neighbors.join(', ') : 'none';
        displayText += `Node ${node}: [ ${neighborString} ]\n`;
    });
    displayElement.textContent = displayText;
}

function clearTraversalLog() {
    const display = document.getElementById('traversal-log-display');
    if(display) {
        display.textContent = "";
    }
}

function appendToTraversalLog(message) {
    const display = document.getElementById('traversal-log-display');
    if(display) {
        display.textContent += message;
        display.scrollTop = display.scrollHeight; // Auto-scroll to bottom
    }
}


// --- Main Algorithm Implementation ---

async function run(algo) {
    // Check if algorithm is already running
    if (isAlgorithmRunning) {
        return; 
    }

    try {
        // Set flag and disable controls
        isAlgorithmRunning = true;
        setControlsDisabled(true);

        // Stop the physics simulation
        simulationRunning = false;
        toggleSimButton.textContent = "Resume Layout";
        
        resetGraph(); 
        
        const startNodeId = parseInt(startNodeInput.value, 10);
        
        if (isNaN(startNodeId) || startNodeId < 0 || startNodeId >= nodes.length) {
            alert("Please enter a valid start node ID.");
            return; // Will still hit 'finally' block
        }

        appendToTraversalLog(`Running ${algo.name.toUpperCase()}...\n`);

        const adjList = buildAdjList();
        let componentCount = 0;

        // First, run from the user-specified start node
        if (nodes.length > 0 && !nodes[startNodeId].visited) {
            componentCount++;
            const color = componentColors[componentCount % componentColors.length];
            
            appendToTraversalLog(`\nComponent ${componentCount} (from node ${startNodeId}):\n`);
            await algo(startNodeId, adjList, color);
            appendToTraversalLog(`\n`);
        }

        // Then, iterate through all other nodes
        for (let i = 0; i < nodes.length; i++) {
            if (!nodes[i].visited) {
                componentCount++;
                const color = componentColors[componentCount % componentColors.length];

                appendToTraversalLog(`\nComponent ${componentCount} (from node ${i}):\n`);
                await algo(i, adjList, color);
                appendToTraversalLog(`\n`);
            }
        }
    } catch (e) {
        console.error("An error occurred during algorithm execution:", e);
    } finally {
        // Re-enable controls and reset flag
        isAlgorithmRunning = false;
        setControlsDisabled(false);
    }
}


async function bfs(startNodeId, adjList, color) {
    const queue = [startNodeId];
    nodes[startNodeId].visited = true;
    
    while(queue.length > 0) {
        const u = queue.shift();
        
        // Print the node as it's visited
        appendToTraversalLog(`${u} `); 

        // Visualize visiting node
        nodes[u].color = VISITING_COLOR;
        drawGraph();
        await sleep(TRAVERSAL_SPEED_MS); // Use the constant for speed

        for (const v of adjList[u]) {
            if (!nodes[v].visited) {
                nodes[v].visited = true;
                queue.push(v);
            }
        }
        
        // Visualize finishing node
        nodes[u].color = color;
        drawGraph();
        await sleep(TRAVERSAL_SPEED_MS); // Use the constant for speed
    }
}


async function dfs(startNodeId, adjList, color) {
    const stack = [startNodeId];

    while (stack.length > 0) {
        const u = stack.pop();

        if (nodes[u].visited) continue;

        nodes[u].visited = true;
        
        // Print the node as it's visited
        appendToTraversalLog(`${u} `); 
        
        // Visualize visiting node
        nodes[u].color = VISITING_COLOR;
        drawGraph();
        await sleep(TRAVERSAL_SPEED_MS); // Use the constant for speed
        
        // In DFS, we color it with the final color right away
        nodes[u].color = color;
        drawGraph();
        await sleep(TRAVERSAL_SPEED_MS); // Use the constant for speed

        // Get neighbors in reverse to maintain a more natural exploration order
        const neighbors = adjList[u].slice().reverse();
        for (const v of neighbors) {
            if (!nodes[v].visited) {
                stack.push(v);
            }
        }
    }
}


// --- Initial call to draw something on page load ---
generateRandomGraph(false);