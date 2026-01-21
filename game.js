// Neon Laser Tag - 3D First Person Game with Laser Maze Mode
// Audio context for sound effects
let audioContext = null;

function initAudio() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playPlayerLaserSound() {
    if (!audioContext) return;
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    // High-pitched laser sound
    oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(220, audioContext.currentTime + 0.15);
    oscillator.type = 'sawtooth';
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.15);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.15);
}

function playEnemyLaserSound() {
    if (!audioContext) return;
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    // Lower, more menacing laser sound
    oscillator.frequency.setValueAtTime(440, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(110, audioContext.currentTime + 0.2);
    oscillator.type = 'square';
    
    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.2);
}

function playHitSound() {
    if (!audioContext) return;
    
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    // Hit confirmation sound
    oscillator.frequency.setValueAtTime(1200, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(1800, audioContext.currentTime + 0.1);
    oscillator.type = 'sine';
    
    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.1);
}

// Game State
const gameState = {
    isPlaying: false,
    isPaused: false,
    score: 0,
    hits: 0,
    shotsFired: 0,
    health: 100,
    energy: 100,
    timeLeft: 120,
    enemies: [],
    lasers: [],
    enemyLasers: []
};

// Three.js Setup
let scene, camera, renderer;
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let isSprinting = false;

// Track pressed keys directly
const pressedKeys = new Set();
let velocity = new THREE.Vector3();
let direction = new THREE.Vector3();
let prevTime = performance.now();

// Jump variables
let isJumping = false;
let jumpVelocity = 0;
const jumpForce = 8;
const gravity = 20;


// Player settings
const playerHeight = 1.8;
const walkSpeed = 4;
const sprintSpeed = 7;
const playerRadius = 0.5;

// Arena settings
const arenaSize = 50;
const wallHeight = 6;

// Pointer Lock
let isLocked = false;
let euler = new THREE.Euler(0, 0, 0, 'YXZ');
const PI_2 = Math.PI / 2;

// Raycaster for shooting
const raycaster = new THREE.Raycaster();

// DOM Elements (initialized after DOM loads)
let startScreen, hud, pauseScreen, gameoverScreen;
let scoreDisplay, timerDisplay, hitsDisplay;
let healthFill, ammoFill, hitMarker, damageOverlay;
let enemySlider, enemyCountDisplay, decreaseBtn, increaseBtn;

// Settings
let selectedEnemyCount = 1;
let gameMode = 'battle'; // 'battle' or 'target'
let controlType = 'keyboard'; // 'keyboard' or 'touch'

// Touch control state
let touchJoystick = { active: false, startX: 0, startY: 0, currentX: 0, currentY: 0 };
let touchLook = { active: false, lastX: 0, lastY: 0 };

// Custom joystick position (null = default position)
let customJoystickPosition = null;

// Target practice hoops
let hoops = [];
let targetPracticeStartTime = 0;


// High scores
let highScores = {
    battle: 0,
    target: 0
};

function loadHighScores() {
    const saved = localStorage.getItem('laserTagHighScores');
    if (saved) {
        try {
            const loaded = JSON.parse(saved);
            highScores = {
                battle: loaded.battle || 0,
                target: loaded.target || 0
            };
        } catch (e) {
            console.log('Could not load high scores');
        }
    }
    updateHighScoreDisplay();
}

function saveHighScores() {
    localStorage.setItem('laserTagHighScores', JSON.stringify(highScores));
}

function updateHighScoreDisplay() {
    const battleEl = document.getElementById('battle-highscore');
    const targetEl = document.getElementById('target-highscore');
    if (battleEl) battleEl.textContent = highScores.battle;
    if (targetEl) targetEl.textContent = highScores.target;
}

function checkAndUpdateHighScore(score) {
    const key = gameMode;
    if (score > highScores[key]) {
        highScores[key] = score;
        saveHighScores();
        updateHighScoreDisplay();
        return true; // New high score!
    }
    return false;
}

function initDOMElements() {
    startScreen = document.getElementById('start-screen');
    hud = document.getElementById('hud');
    pauseScreen = document.getElementById('pause-screen');
    gameoverScreen = document.getElementById('gameover-screen');
    scoreDisplay = document.getElementById('score');
    timerDisplay = document.getElementById('timer');
    hitsDisplay = document.getElementById('hits');
    healthFill = document.getElementById('health-fill');
    ammoFill = document.getElementById('ammo-fill');
    hitMarker = document.getElementById('hit-marker');
    damageOverlay = document.getElementById('damage-overlay');
    enemySlider = document.getElementById('enemy-slider');
    enemyCountDisplay = document.getElementById('enemy-count-display');
    decreaseBtn = document.getElementById('decrease-btn');
    increaseBtn = document.getElementById('increase-btn');
}

// Initialize Three.js
function init() {
    // Initialize DOM elements first
    initDOMElements();

    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a1a);
    scene.fog = new THREE.Fog(0x0a0a1a, 10, 60);

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, playerHeight, 0);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.outline = 'none';
    renderer.domElement.tabIndex = -1; // Prevent canvas from stealing focus
    document.body.insertBefore(renderer.domElement, document.body.firstChild);

    // Lights
    createLights();

    // Arena
    createArena();

    // Events
    setupEventListeners();

    // Start render loop
    animate();
}

function createLights() {
    // Ambient light
    const ambient = new THREE.AmbientLight(0x111122, 0.5);
    scene.add(ambient);

    // Main overhead lights
    const spotLight1 = new THREE.SpotLight(0x00ffff, 1);
    spotLight1.position.set(0, 20, 0);
    spotLight1.angle = Math.PI / 3;
    spotLight1.penumbra = 0.5;
    spotLight1.castShadow = true;
    scene.add(spotLight1);

    // Corner lights
    const colors = [0x00ffff, 0xff00ff, 0x00ff00, 0xff0066];
    const positions = [
        [-20, 10, -20],
        [20, 10, -20],
        [-20, 10, 20],
        [20, 10, 20]
    ];

    positions.forEach((pos, i) => {
        const light = new THREE.PointLight(colors[i], 0.8, 30);
        light.position.set(...pos);
        scene.add(light);

        // Light glow sphere
        const glowGeo = new THREE.SphereGeometry(0.3, 16, 16);
        const glowMat = new THREE.MeshBasicMaterial({ color: colors[i] });
        const glow = new THREE.Mesh(glowGeo, glowMat);
        glow.position.set(...pos);
        scene.add(glow);
    });
}

function createArena() {
    // Floor
    const floorGeo = new THREE.PlaneGeometry(arenaSize, arenaSize);
    const floorMat = new THREE.MeshStandardMaterial({
        color: 0x111122,
        metalness: 0.8,
        roughness: 0.2
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Floor grid lines
    const gridHelper = new THREE.GridHelper(arenaSize, 50, 0x00ffff, 0x002233);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    // Walls
    createWalls();

    // Obstacles
    createObstacles();

    // Decorative elements removed - they were confusing in target practice mode
}

function createWalls() {
    const wallMat = new THREE.MeshStandardMaterial({
        color: 0x1a1a2e,
        metalness: 0.5,
        roughness: 0.3,
        emissive: 0x000011,
        emissiveIntensity: 0.2
    });

    const wallPositions = [
        { pos: [0, wallHeight / 2, -arenaSize / 2], rot: [0, 0, 0] },
        { pos: [0, wallHeight / 2, arenaSize / 2], rot: [0, Math.PI, 0] },
        { pos: [-arenaSize / 2, wallHeight / 2, 0], rot: [0, Math.PI / 2, 0] },
        { pos: [arenaSize / 2, wallHeight / 2, 0], rot: [0, -Math.PI / 2, 0] }
    ];

    wallPositions.forEach(w => {
        const wallGeo = new THREE.BoxGeometry(arenaSize, wallHeight, 0.5);
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.set(...w.pos);
        wall.rotation.set(...w.rot);
        wall.userData.isWall = true;
        wall.userData.size = [arenaSize, wallHeight, 0.5];
        scene.add(wall);

        // Neon trim on walls
        const trimGeo = new THREE.BoxGeometry(arenaSize, 0.1, 0.6);
        const trimMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
        const trim = new THREE.Mesh(trimGeo, trimMat);
        trim.position.set(...w.pos);
        trim.position.y = wallHeight - 0.2;
        trim.rotation.set(...w.rot);
        scene.add(trim);
    });
}

function createObstacles() {
    const obstacles = [
        // Central structure
        { type: 'box', pos: [0, 2, 0], size: [4, 4, 4] },
        
        // Corner barriers
        { type: 'box', pos: [-15, 1.5, -15], size: [6, 3, 1] },
        { type: 'box', pos: [15, 1.5, -15], size: [6, 3, 1] },
        { type: 'box', pos: [-15, 1.5, 15], size: [6, 3, 1] },
        { type: 'box', pos: [15, 1.5, 15], size: [6, 3, 1] },
        
        // Side covers
        { type: 'box', pos: [-20, 1.5, 0], size: [2, 3, 8] },
        { type: 'box', pos: [20, 1.5, 0], size: [2, 3, 8] },
        { type: 'box', pos: [0, 1.5, -20], size: [8, 3, 2] },
        // Removed wall at z=20 (was blocking spawn area)
        
        // Pillars
        { type: 'cylinder', pos: [-10, 2.5, -10], size: [1, 1, 5] },
        { type: 'cylinder', pos: [10, 2.5, -10], size: [1, 1, 5] },
        { type: 'cylinder', pos: [-10, 2.5, 10], size: [1, 1, 5] },
        { type: 'cylinder', pos: [10, 2.5, 10], size: [1, 1, 5] },
        
        // Random cover
        { type: 'box', pos: [-8, 1, 5], size: [3, 2, 1] },
        { type: 'box', pos: [8, 1, -5], size: [3, 2, 1] },
        { type: 'box', pos: [5, 1, -12], size: [1, 2, 4] },
        { type: 'box', pos: [-5, 1, -12], size: [1, 2, 4] }
    ];

    obstacles.forEach(obs => {
        let geo, mesh;
        const mat = new THREE.MeshStandardMaterial({
            color: 0x2a2a4e,
            metalness: 0.6,
            roughness: 0.3
        });

        if (obs.type === 'box') {
            geo = new THREE.BoxGeometry(...obs.size);
        } else if (obs.type === 'cylinder') {
            geo = new THREE.CylinderGeometry(obs.size[0], obs.size[1], obs.size[2], 16);
        }

        mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(...obs.pos);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.isObstacle = true;
        mesh.userData.size = obs.size;
        scene.add(mesh);

        // Add neon edge glow
        const edgeGeo = new THREE.EdgesGeometry(geo);
        const edgeMat = new THREE.LineBasicMaterial({ color: 0x00ffff, linewidth: 2 });
        const edges = new THREE.LineSegments(edgeGeo, edgeMat);
        edges.position.copy(mesh.position);
        scene.add(edges);
    });
}

function createDecorations() {
    // Floating holographic elements
    for (let i = 0; i < 10; i++) {
        const geo = new THREE.TorusGeometry(0.5, 0.1, 8, 16);
        const mat = new THREE.MeshBasicMaterial({
            color: Math.random() > 0.5 ? 0x00ffff : 0xff00ff,
            transparent: true,
            opacity: 0.5
        });
        const torus = new THREE.Mesh(geo, mat);
        torus.position.set(
            (Math.random() - 0.5) * 40,
            3 + Math.random() * 3,
            (Math.random() - 0.5) * 40
        );
        torus.userData.floatOffset = Math.random() * Math.PI * 2;
        torus.userData.isDecoration = true;
        scene.add(torus);
    }
}

// Random names for enemies
const enemyNames = [
    'Shadow', 'Viper', 'Ghost', 'Blaze', 'Storm', 'Raven', 
    'Phoenix', 'Cobra', 'Wolf', 'Hawk', 'Reaper', 'Spectre',
    'Ninja', 'Titan', 'Fury', 'Doom', 'Chaos', 'Nova',
    'Apex', 'Zero', 'Bolt', 'Flash', 'Surge', 'Blade',
    'Striker', 'Hunter', 'Sniper', 'Tank', 'Ace', 'Maverick'
];

// Enemy special abilities based on name
function getEnemyAbilities(name) {
    const baseName = name.split('_')[0]; // Remove number suffix if any
    
    return {
        // Sniper: lasers go farther
        longRange: baseName === 'Sniper',
        
        // Titan and Apex: stronger lasers (more damage)
        strongLasers: baseName === 'Titan' || baseName === 'Apex',
        
        // Hunter: always follows player
        hunter: baseName === 'Hunter',
        
        // Ghost: can go through walls
        ghostWalk: baseName === 'Ghost',
        
        // Bolt and Flash: move faster
        fast: baseName === 'Bolt' || baseName === 'Flash',
        
        // Viper, Cobra, Tank, Ace, Maverick: slower
        slow: ['Viper', 'Cobra', 'Tank', 'Ace', 'Maverick'].includes(baseName),
        
        // Storm and Phoenix: shoot two lasers
        dualShot: baseName === 'Storm' || baseName === 'Phoenix'
    };
}

// Track used names to ensure uniqueness
let usedNames = [];

function getRandomName() {
    // If we've used all names, add numbers to make them unique
    if (usedNames.length >= enemyNames.length) {
        const baseName = enemyNames[Math.floor(Math.random() * enemyNames.length)];
        let name = baseName + '_' + Math.floor(Math.random() * 999);
        while (usedNames.includes(name)) {
            name = baseName + '_' + Math.floor(Math.random() * 999);
        }
        usedNames.push(name);
        return name;
    }
    
    // Get an unused name
    let name;
    do {
        name = enemyNames[Math.floor(Math.random() * enemyNames.length)];
    } while (usedNames.includes(name));
    
    usedNames.push(name);
    return name;
}

function createNameTag(name) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    
    // Background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.roundRect(0, 0, 256, 64, 8);
    ctx.fill();
    
    // Border
    ctx.strokeStyle = '#ff0066';
    ctx.lineWidth = 2;
    ctx.roundRect(0, 0, 256, 64, 8);
    ctx.stroke();
    
    // Text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 128, 32);
    
    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ 
        map: texture,
        transparent: true
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(2, 0.5, 1);
    
    return sprite;
}

function createHoop(position, color, size = 1.5) {
    const hoopGroup = new THREE.Group();
    
    // Main ring
    const ringGeo = new THREE.TorusGeometry(size, 0.08, 16, 32);
    const ringMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.9
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    hoopGroup.add(ring);
    
    // Inner glow ring
    const innerGeo = new THREE.TorusGeometry(size - 0.1, 0.03, 16, 32);
    const innerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.5
    });
    const innerRing = new THREE.Mesh(innerGeo, innerMat);
    hoopGroup.add(innerRing);
    
    // Outer glow ring
    const outerGeo = new THREE.TorusGeometry(size + 0.1, 0.03, 16, 32);
    const outerMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.3
    });
    const outerRing = new THREE.Mesh(outerGeo, outerMat);
    hoopGroup.add(outerRing);
    
    hoopGroup.position.set(...position);
    
    // Random rotation to make it interesting
    hoopGroup.rotation.x = (Math.random() - 0.5) * 0.5;
    hoopGroup.rotation.y = Math.random() * Math.PI * 2;
    
    hoopGroup.userData = {
        isHoop: true,
        color: color,
        size: size,
        hit: false,
        points: color === 0x00ffff ? 15 : 5, // Blue hoops 15pts, Pink hoops 5pts
        originalY: position[1]
    };
    
    scene.add(hoopGroup);
    hoops.push(hoopGroup);
    
    return hoopGroup;
}

function spawnHoops() {
    // Clear existing hoops
    hoops.forEach(h => scene.remove(h));
    hoops = [];
    
    // Create blue hoops (15 points each) - spread around the arena
    const bluePositions = [
        [-18, 2.5, -18],   // Far back left corner
        [18, 2.5, -18],    // Far back right corner
        [-18, 2.5, 18],    // Far front left corner
        [18, 2.5, 18],     // Far front right corner
        [0, 2, -22],       // Far back center
        [0, 2, 22]         // Far front center
    ];
    
    bluePositions.forEach(pos => {
        createHoop(pos, 0x00ffff, 0.8);
    });
    
    // Create pink hoops (5 points each) - around the mid area
    const pinkPositions = [
        [-22, 2.5, 0],     // Far left side
        [22, 2.5, 0],      // Far right side
        [-12, 4, -12],     // Back left, higher up
        [12, 4, 12],       // Front right, higher up
        [0, 5.5, 0]        // High above center
    ];
    
    pinkPositions.forEach(pos => {
        createHoop(pos, 0xff00ff, 1.2);
    });
}

function resetHoops() {
    hoops.forEach(hoop => {
        hoop.userData.hit = false;
        // Reset opacity
        hoop.children.forEach(child => {
            if (child.material) {
                if (child === hoop.children[0]) {
                    child.material.opacity = 0.9;
                }
            }
        });
    });
}

function checkHoopHits(origin, direction, maxDistance) {
    // Check if laser passes through any hoop
    let hitAnyHoop = false;
    
    hoops.forEach(hoop => {
        if (hoop.userData.hit) return; // Already hit this hoop
        
        // Get hoop position and calculate if ray passes through
        const hoopPos = hoop.position.clone();
        const hoopSize = hoop.userData.size;
        
        // Calculate closest point on ray to hoop center
        const toHoop = new THREE.Vector3().subVectors(hoopPos, origin);
        const projLength = toHoop.dot(direction);
        
        // Check if hoop is in front and within extended range for hoops
        if (projLength < 0 || projLength > 50) return;
        
        // Get closest point on ray
        const closestPoint = origin.clone().add(direction.clone().multiplyScalar(projLength));
        
        // Calculate distance from closest point to hoop center
        const distToCenter = closestPoint.distanceTo(hoopPos);
        
        // Check if laser passes through the hoop (more generous hit detection)
        if (distToCenter < hoopSize * 1.2) {
            // Hit! Mark hoop as hit
            hoop.userData.hit = true;
            hitAnyHoop = true;
            gameState.hits++;
            gameState.score += hoop.userData.points;
            
            // Play hit sound
            playHitSound();
            
            // Visual feedback - make hoop glow and fade
            hoop.children.forEach(child => {
                if (child.material) {
                    child.material.opacity = 0.3;
                }
            });
            
            // Show message
            const color = hoop.userData.color === 0x00ffff ? 'BLUE' : 'PINK';
            showMessage(`+${hoop.userData.points} ${color} HOOP!`);
            showHitMarker();
            
            // Create particle effect at hoop
            createHoopHitEffect(hoopPos, hoop.userData.color);
            
            updateHUD();
        }
    });
    
    // Check if all hoops hit after processing all hoops
    if (hitAnyHoop) {
        const allHit = hoops.every(h => h.userData.hit);
        if (allHit) {
            // Calculate time taken
            const timeTaken = (performance.now() - targetPracticeStartTime) / 1000;
            
            // Time bonus: faster = more points
            // Under 10 seconds = 1000 bonus
            // Under 20 seconds = 750 bonus
            // Under 30 seconds = 500 bonus
            // Under 45 seconds = 300 bonus
            // Under 60 seconds = 150 bonus
            // Over 60 seconds = 50 bonus
            let timeBonus = 50;
            if (timeTaken < 10) {
                timeBonus = 1000;
            } else if (timeTaken < 20) {
                timeBonus = 750;
            } else if (timeTaken < 30) {
                timeBonus = 500;
            } else if (timeTaken < 45) {
                timeBonus = 300;
            } else if (timeTaken < 60) {
                timeBonus = 150;
            }
            
            // Add completion bonus
            const completionBonus = 500;
            const totalBonus = completionBonus + timeBonus;
            
            gameState.score += totalBonus;
            updateHUD();
            
            // Show big completion message with time
            const timeStr = timeTaken.toFixed(1);
            showBigMessage(`COMPLETED IN ${timeStr}s! +${totalBonus}`);
            
            // End the round after a short delay
            setTimeout(() => {
                endGame(true);
            }, 2500);
        }
    }
}

function updateHoops(time) {
    hoops.forEach((hoop, index) => {
        if (!hoop.userData.hit) {
            // Gentle rotation animation
            hoop.rotation.z = Math.sin(time * 0.001 + index) * 0.1;
            
            // Gentle floating animation
            hoop.position.y = hoop.userData.originalY + Math.sin(time * 0.002 + index * 0.5) * 0.2;
        }
    });
}

function createHoopHitEffect(position, color) {
    // Create ring burst effect
    for (let i = 0; i < 15; i++) {
        const angle = (i / 15) * Math.PI * 2;
        const sparkGeo = new THREE.SphereGeometry(0.08, 4, 4);
        const sparkMat = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 1
        });
        const spark = new THREE.Mesh(sparkGeo, sparkMat);
        spark.position.copy(position);
        
        const speed = 5 + Math.random() * 3;
        spark.userData.velocity = new THREE.Vector3(
            Math.cos(angle) * speed,
            (Math.random() - 0.5) * 3,
            Math.sin(angle) * speed
        );
        spark.userData.lifetime = 0.8;
        scene.add(spark);

        const animateSpark = () => {
            spark.userData.lifetime -= 0.016;
            if (spark.userData.lifetime <= 0) {
                scene.remove(spark);
                return;
            }
            spark.position.add(spark.userData.velocity.clone().multiplyScalar(0.016));
            spark.userData.velocity.multiplyScalar(0.95);
            spark.material.opacity = spark.userData.lifetime;
            requestAnimationFrame(animateSpark);
        };
        animateSpark();
    }
}

function spawnEnemies() {
    const enemyCount = selectedEnemyCount;
    
    for (let i = 0; i < enemyCount; i++) {
        // Generate random spawn position around the arena edges
        let spawnX, spawnZ;
        const side = Math.floor(Math.random() * 4);
        
        switch(side) {
            case 0: // Top edge
                spawnX = (Math.random() - 0.5) * 40;
                spawnZ = -18 - Math.random() * 4;
                break;
            case 1: // Bottom edge
                spawnX = (Math.random() - 0.5) * 40;
                spawnZ = 18 + Math.random() * 4;
                break;
            case 2: // Left edge
                spawnX = -18 - Math.random() * 4;
                spawnZ = (Math.random() - 0.5) * 40;
                break;
            case 3: // Right edge
                spawnX = 18 + Math.random() * 4;
                spawnZ = (Math.random() - 0.5) * 40;
                break;
        }
        
        // Clamp to arena bounds
        spawnX = Math.max(-22, Math.min(22, spawnX));
        spawnZ = Math.max(-22, Math.min(22, spawnZ));
        
        createEnemy([spawnX, 1.2, spawnZ]);
    }
}

function createEnemy(position) {
    const enemyGroup = new THREE.Group();

    // Body material
    const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xff0066,
        emissive: 0xff0033,
        emissiveIntensity: 0.3,
        metalness: 0.7,
        roughness: 0.3
    });

    // Body - use cylinder with spheres for capsule shape (compatible with all Three.js versions)
    const bodyGeo = new THREE.CylinderGeometry(0.4, 0.4, 1, 16);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.7;
    enemyGroup.add(body);

    // Top sphere for capsule
    const topSphereGeo = new THREE.SphereGeometry(0.4, 16, 8);
    const topSphere = new THREE.Mesh(topSphereGeo, bodyMat);
    topSphere.position.y = 1.2;
    enemyGroup.add(topSphere);

    // Bottom sphere for capsule
    const bottomSphere = new THREE.Mesh(topSphereGeo, bodyMat);
    bottomSphere.position.y = 0.2;
    enemyGroup.add(bottomSphere);

    // Head
    const headGeo = new THREE.SphereGeometry(0.35, 16, 16);
    const headMat = new THREE.MeshStandardMaterial({
        color: 0xff0066,
        emissive: 0xff0033,
        emissiveIntensity: 0.3
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.8;
    enemyGroup.add(head);

    // Visor
    const visorGeo = new THREE.BoxGeometry(0.5, 0.15, 0.1);
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 1.85, 0.3);
    enemyGroup.add(visor);

    enemyGroup.position.set(...position);

    // Generate name and create name tag
    const name = getRandomName();
    const nameTag = createNameTag(name);
    nameTag.position.y = 2.5;
    enemyGroup.add(nameTag);

    // Get special abilities based on name
    const abilities = getEnemyAbilities(name);
    
    // Calculate speed based on abilities
    let speed = 1.5 + Math.random() * 1;
    if (abilities.fast) {
        speed = 3.5 + Math.random() * 1; // Bolt and Flash are faster
    } else if (abilities.slow) {
        speed = 0.8 + Math.random() * 0.5; // Viper, Cobra, Tank, Ace, Maverick are slower
    }

    // Enemy AI data
    enemyGroup.userData = {
        isEnemy: true,
        health: 100,
        targetPosition: new THREE.Vector3(),
        moveTimer: 0,
        shootTimer: 0.5 + Math.random() * 1,
        state: 'patrol',
        speed: speed,
        name: name,
        nameTag: nameTag,
        abilities: abilities
    };

    scene.add(enemyGroup);
    gameState.enemies.push(enemyGroup);
}

function setupEventListeners() {
    // Start button
    document.getElementById('start-btn').addEventListener('click', (e) => {
        e.target.blur(); // Remove focus from button
        startGame();
    });
    document.getElementById('resume-btn').addEventListener('click', resumeGame);
    document.getElementById('restart-btn').addEventListener('click', restartGame);
    document.getElementById('playagain-btn').addEventListener('click', restartGame);
    document.getElementById('mainmenu-btn').addEventListener('click', goToMainMenu);

    // Game mode selector
    document.getElementById('battle-mode-btn').addEventListener('click', () => {
        gameMode = 'battle';
        document.getElementById('battle-mode-btn').classList.add('active');
        document.getElementById('target-mode-btn').classList.remove('active');
        document.getElementById('enemy-selector').classList.remove('disabled');
    });

    document.getElementById('target-mode-btn').addEventListener('click', () => {
        gameMode = 'target';
        document.getElementById('target-mode-btn').classList.add('active');
        document.getElementById('battle-mode-btn').classList.remove('active');
        document.getElementById('enemy-selector').classList.add('disabled');
    });

    // Control type selector
    document.getElementById('keyboard-ctrl-btn').addEventListener('click', () => {
        controlType = 'keyboard';
        document.getElementById('keyboard-ctrl-btn').classList.add('active');
        document.getElementById('touch-ctrl-btn').classList.remove('active');
        document.getElementById('position-joystick-btn').classList.add('hidden');
    });

    document.getElementById('touch-ctrl-btn').addEventListener('click', () => {
        controlType = 'touch';
        document.getElementById('touch-ctrl-btn').classList.add('active');
        document.getElementById('keyboard-ctrl-btn').classList.remove('active');
        document.getElementById('position-joystick-btn').classList.remove('hidden');
    });

    // Joystick positioning
    setupJoystickPositioning();

    // Enemy count selector
    enemySlider.addEventListener('input', (e) => {
        selectedEnemyCount = parseInt(e.target.value);
        enemyCountDisplay.textContent = selectedEnemyCount;
    });

    decreaseBtn.addEventListener('click', () => {
        if (selectedEnemyCount > 1) {
            selectedEnemyCount--;
            enemySlider.value = selectedEnemyCount;
            enemyCountDisplay.textContent = selectedEnemyCount;
        }
    });

    increaseBtn.addEventListener('click', () => {
        if (selectedEnemyCount < 20) {
            selectedEnemyCount++;
            enemySlider.value = selectedEnemyCount;
            enemyCountDisplay.textContent = selectedEnemyCount;
        }
    });

    // Keyboard - use both window and document for Safari compatibility
    window.addEventListener('keydown', onKeyDown, false);
    window.addEventListener('keyup', onKeyUp, false);
    document.addEventListener('keydown', onKeyDown, false);
    document.addEventListener('keyup', onKeyUp, false);
    document.body.addEventListener('keydown', onKeyDown, false);
    document.body.addEventListener('keyup', onKeyUp, false);

    // Touch controls
    setupTouchControls();
    setupMenuButton();

    // Mouse
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('click', onMouseClick);
    
    // Additional click handler on canvas for Safari focus
    renderer.domElement.addEventListener('click', () => {
        document.body.focus();
        if (gameState.isPlaying && !gameState.isPaused && !isLocked) {
            renderer.domElement.requestPointerLock();
        }
    });

    // Pointer lock
    document.addEventListener('pointerlockchange', onPointerLockChange);

    // Window resize
    window.addEventListener('resize', onWindowResize);
}

// Track when game started to prevent immediate pause
let gameStartTime = 0;

function onKeyDown(e) {
    const key = (e.key || '').toLowerCase();
    const keyCode = e.keyCode || e.which;
    
    // Track the key
    pressedKeys.add(keyCode);
    pressedKeys.add(key);
    
    // Handle escape - but not within 500ms of game start
    if ((key === 'escape' || keyCode === 27) && gameState.isPlaying) {
        if (performance.now() - gameStartTime > 500) {
            togglePause();
        }
        e.preventDefault();
        return;
    }
    
    if (!gameState.isPlaying || gameState.isPaused) return;

    // W / Up
    if (key === 'w' || key === 'arrowup' || keyCode === 87 || keyCode === 38) {
        moveForward = true;
        e.preventDefault();
    }
    // S / Down
    if (key === 's' || key === 'arrowdown' || keyCode === 83 || keyCode === 40) {
        moveBackward = true;
        e.preventDefault();
    }
    // A / Left
    if (key === 'a' || key === 'arrowleft' || keyCode === 65 || keyCode === 37) {
        moveLeft = true;
        e.preventDefault();
    }
    // D / Right
    if (key === 'd' || key === 'arrowright' || keyCode === 68 || keyCode === 39) {
        moveRight = true;
        e.preventDefault();
    }
    // Shift
    if (key === 'shift' || keyCode === 16) {
        isSprinting = true;
    }
    // Space
    if (key === ' ' || keyCode === 32) {
        if (!isJumping) {
            isJumping = true;
            jumpVelocity = jumpForce;
        }
        e.preventDefault();
    }
}

function onKeyUp(e) {
    const key = (e.key || '').toLowerCase();
    const keyCode = e.keyCode || e.which;
    
    // Remove from tracked keys
    pressedKeys.delete(keyCode);
    pressedKeys.delete(key);
    
    // W key
    if (key === 'w' || keyCode === 87 || key === 'arrowup' || keyCode === 38) {
        moveForward = false;
    }
    // S key
    if (key === 's' || keyCode === 83 || key === 'arrowdown' || keyCode === 40) {
        moveBackward = false;
    }
    // A key
    if (key === 'a' || keyCode === 65 || key === 'arrowleft' || keyCode === 37) {
        moveLeft = false;
    }
    // D key
    if (key === 'd' || keyCode === 68 || key === 'arrowright' || keyCode === 39) {
        moveRight = false;
    }
    // Shift key
    if (key === 'shift' || keyCode === 16) {
        isSprinting = false;
    }
}

function onMouseMove(e) {
    if (!gameState.isPlaying || gameState.isPaused) return;
    
    // Allow mouse look if we have pointer lock OR if mouse button is held
    if (!isLocked && e.buttons === 0) return;

    const movementX = e.movementX || 0;
    const movementY = e.movementY || 0;

    euler.setFromQuaternion(camera.quaternion);
    euler.y -= movementX * 0.002;
    euler.x -= movementY * 0.002;
    euler.x = Math.max(-PI_2, Math.min(PI_2, euler.x));
    camera.quaternion.setFromEuler(euler);
}

function onMouseClick(e) {
    // Ensure body has focus for keyboard events
    document.body.focus();
    
    if (!gameState.isPlaying) return;

    if (!isLocked) {
        renderer.domElement.requestPointerLock();
        // Still allow shooting even without pointer lock
    }

    if (gameState.isPaused) return;

    // Shoot laser
    shoot();
}

function onPointerLockChange() {
    isLocked = document.pointerLockElement === renderer.domElement;
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function setupMenuButton() {
    const menuBtn = document.getElementById('menu-btn');
    if (!menuBtn) return;
    
    menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (gameState.isPlaying && !gameState.isPaused) {
            togglePause();
        }
    });
    
    menuBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (gameState.isPlaying && !gameState.isPaused) {
            togglePause();
        }
    });
}

function setupJoystickPositioning() {
    const positionBtn = document.getElementById('position-joystick-btn');
    const overlay = document.getElementById('joystick-position-overlay');
    const preview = document.getElementById('joystick-preview');
    const confirmBtn = document.getElementById('confirm-position-btn');
    const cancelBtn = document.getElementById('cancel-position-btn');
    
    if (!positionBtn || !overlay) return;
    
    let tempPosition = null;
    
    // Load saved position from localStorage
    const saved = localStorage.getItem('joystickPosition');
    if (saved) {
        try {
            customJoystickPosition = JSON.parse(saved);
            positionBtn.textContent = '📍 REPOSITION JOYSTICK';
        } catch (e) {}
    }
    
    // Open positioning overlay
    positionBtn.addEventListener('click', () => {
        overlay.classList.remove('hidden');
        tempPosition = customJoystickPosition ? { ...customJoystickPosition } : null;
        
        // Position preview at current position or center
        if (tempPosition) {
            preview.style.left = tempPosition.x + 'px';
            preview.style.top = tempPosition.y + 'px';
            preview.style.transform = 'translate(-50%, -50%)';
        } else {
            // Default bottom-left position
            preview.style.left = '90px';
            preview.style.bottom = '90px';
            preview.style.top = 'auto';
            preview.style.transform = 'translate(-50%, 50%)';
        }
    });
    
    // Handle tap/click on overlay to position joystick
    overlay.addEventListener('click', (e) => {
        if (e.target === confirmBtn || e.target === cancelBtn) return;
        
        tempPosition = { x: e.clientX, y: e.clientY };
        preview.style.left = e.clientX + 'px';
        preview.style.top = e.clientY + 'px';
        preview.style.bottom = 'auto';
        preview.style.transform = 'translate(-50%, -50%)';
    });
    
    overlay.addEventListener('touchstart', (e) => {
        if (e.target === confirmBtn || e.target === cancelBtn) return;
        e.preventDefault();
        
        const touch = e.touches[0];
        tempPosition = { x: touch.clientX, y: touch.clientY };
        preview.style.left = touch.clientX + 'px';
        preview.style.top = touch.clientY + 'px';
        preview.style.bottom = 'auto';
        preview.style.transform = 'translate(-50%, -50%)';
    });
    
    // Confirm position
    confirmBtn.addEventListener('click', () => {
        if (tempPosition) {
            customJoystickPosition = tempPosition;
            localStorage.setItem('joystickPosition', JSON.stringify(customJoystickPosition));
            positionBtn.textContent = '📍 REPOSITION JOYSTICK';
        }
        overlay.classList.add('hidden');
    });
    
    // Cancel positioning
    cancelBtn.addEventListener('click', () => {
        overlay.classList.add('hidden');
    });
}

// Additional movement flags for on-screen controls
let moveLeft_flag = false;
let moveRight_flag = false;

// Track touch timing for tap-to-fire
let touchStartTime = 0;
let touchStartPos = { x: 0, y: 0 };

function setupTouchControls() {
    const joystickZone = document.getElementById('joystick-zone');
    const joystickStick = document.getElementById('joystick-stick');
    const lookZone = document.getElementById('look-zone');

    if (!joystickZone || !lookZone) return;

    // Joystick for movement
    joystickZone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const touch = e.touches[0];
        const rect = joystickZone.getBoundingClientRect();
        touchJoystick.active = true;
        touchJoystick.startX = rect.left + rect.width / 2;
        touchJoystick.startY = rect.top + rect.height / 2;
        touchJoystick.currentX = touch.clientX;
        touchJoystick.currentY = touch.clientY;
    });

    joystickZone.addEventListener('touchmove', (e) => {
        e.preventDefault();
        if (!touchJoystick.active) return;
        const touch = e.touches[0];
        touchJoystick.currentX = touch.clientX;
        touchJoystick.currentY = touch.clientY;

        // Update joystick visual
        const maxDist = 35;
        let dx = touchJoystick.currentX - touchJoystick.startX;
        let dy = touchJoystick.currentY - touchJoystick.startY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > maxDist) {
            dx = (dx / dist) * maxDist;
            dy = (dy / dist) * maxDist;
        }
        joystickStick.style.transform = `translate(${dx}px, ${dy}px)`;

        // Update movement flags
        const threshold = 10;
        moveForward = dy < -threshold;
        moveBackward = dy > threshold;
        moveLeft = dx < -threshold;
        moveRight = dx > threshold;
    });

    joystickZone.addEventListener('touchend', (e) => {
        e.preventDefault();
        touchJoystick.active = false;
        joystickStick.style.transform = 'translate(0, 0)';
        moveForward = false;
        moveBackward = false;
        moveLeft = false;
        moveRight = false;
    });

    // Look zone for camera rotation AND tap-to-fire
    lookZone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        touchLook.active = true;
        touchLook.lastX = touch.clientX;
        touchLook.lastY = touch.clientY;
        
        // Track for tap detection
        touchStartTime = performance.now();
        touchStartPos.x = touch.clientX;
        touchStartPos.y = touch.clientY;
    });

    lookZone.addEventListener('touchmove', (e) => {
        e.preventDefault();
        if (!touchLook.active || !gameState.isPlaying || gameState.isPaused) return;

        const touch = e.touches[0];
        const movementX = touch.clientX - touchLook.lastX;
        const movementY = touch.clientY - touchLook.lastY;
        touchLook.lastX = touch.clientX;
        touchLook.lastY = touch.clientY;

        // Rotate camera
        euler.setFromQuaternion(camera.quaternion);
        euler.y -= movementX * 0.005;
        euler.x -= movementY * 0.005;
        euler.x = Math.max(-PI_2, Math.min(PI_2, euler.x));
        camera.quaternion.setFromEuler(euler);
    });

    lookZone.addEventListener('touchend', (e) => {
        e.preventDefault();
        touchLook.active = false;
        
        // Check if this was a tap (short duration, minimal movement)
        const touchDuration = performance.now() - touchStartTime;
        const touch = e.changedTouches[0];
        const moveDistance = Math.sqrt(
            Math.pow(touch.clientX - touchStartPos.x, 2) + 
            Math.pow(touch.clientY - touchStartPos.y, 2)
        );
        
        // Fire if it was a quick tap with minimal movement
        if (touchDuration < 200 && moveDistance < 20) {
            if (gameState.isPlaying && !gameState.isPaused) {
                shoot();
            }
        }
    });
}

function startGame() {
    // Track start time to prevent immediate pause from escape key
    gameStartTime = performance.now();
    
    // Initialize audio (must be done after user interaction)
    initAudio();
    
    gameState.isPlaying = true;
    gameState.isPaused = false;
    gameState.score = 0;
    gameState.hits = 0;
    gameState.shotsFired = 0;
    gameState.health = 100;
    gameState.energy = 100;
    gameState.timeLeft = 120;

    // Reset movement flags
    moveForward = false;
    moveBackward = false;
    moveLeft = false;
    moveRight = false;
    isSprinting = false;
    
    // Reset jump state
    isJumping = false;
    jumpVelocity = 0;

    // Reset player position - spawn in a clear area (away from all obstacles)
    camera.position.set(0, playerHeight, 22);
    euler.set(0, 0, 0);
    camera.quaternion.setFromEuler(euler);

    // Clear existing enemies
    gameState.enemies.forEach(e => scene.remove(e));
    gameState.enemies = [];
    gameState.lasers.forEach(l => scene.remove(l));
    gameState.lasers = [];
    gameState.enemyLasers.forEach(l => scene.remove(l));
    gameState.enemyLasers = [];
    
    // Reset used names for fresh unique names
    usedNames = [];

    // Spawn based on game mode
    if (gameMode === 'battle') {
        spawnEnemies();
    } else if (gameMode === 'target') {
        spawnHoops();
        targetPracticeStartTime = performance.now();
    }

    // Update UI
    startScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    document.body.classList.add('game-active');
    updateHUD();

    // Show menu button
    const menuBtn = document.getElementById('menu-btn');
    if (menuBtn) {
        menuBtn.classList.remove('hidden');
    }
    
    // Setup controls based on control type
    if (controlType === 'keyboard') {
        document.getElementById('touch-controls').classList.add('hidden');
        // Focus handling for Safari
        document.body.focus();
        
        // Try pointer lock after a delay
        setTimeout(() => {
            document.body.focus();
            try {
                renderer.domElement.requestPointerLock();
            } catch (err) {}
        }, 200);
    } else {
        document.getElementById('touch-controls').classList.remove('hidden');
        
        // Apply custom joystick position if set
        const joystickZone = document.getElementById('joystick-zone');
        if (joystickZone && customJoystickPosition) {
            joystickZone.style.left = (customJoystickPosition.x - 75) + 'px';
            joystickZone.style.top = (customJoystickPosition.y - 75) + 'px';
            joystickZone.style.bottom = 'auto';
        } else if (joystickZone) {
            // Reset to default position
            joystickZone.style.left = '30px';
            joystickZone.style.bottom = '30px';
            joystickZone.style.top = 'auto';
        }
    }

    // Start game timer
    startGameTimer();
}

function startGameTimer() {
    if (gameState.timerInterval) clearInterval(gameState.timerInterval);
    
    gameState.timerInterval = setInterval(() => {
        if (!gameState.isPaused && gameState.isPlaying) {
            gameState.timeLeft--;
            updateHUD();

            if (gameState.timeLeft <= 0) {
                endGame(true);
            }
        }
    }, 1000);
}

function togglePause() {
    if (!gameState.isPlaying) return;

    gameState.isPaused = !gameState.isPaused;
    pauseScreen.classList.toggle('hidden', !gameState.isPaused);

    if (gameState.isPaused) {
        document.exitPointerLock();
        document.body.classList.remove('game-active');
    } else {
        document.body.classList.add('game-active');
    }
}

function resumeGame() {
    gameState.isPaused = false;
    pauseScreen.classList.add('hidden');
    document.body.classList.add('game-active');
    
    // Reset movement flags to prevent stuck keys
    moveForward = false;
    moveBackward = false;
    moveLeft = false;
    moveRight = false;
    isSprinting = false;
    
    // Reset jump if on ground
    if (camera.position.y <= playerHeight) {
        isJumping = false;
        jumpVelocity = 0;
    }
    
    // Update start time to prevent immediate re-pause
    gameStartTime = performance.now();
    
    // Focus and try pointer lock
    document.body.focus();
    try {
        renderer.domElement.requestPointerLock();
    } catch (e) {}
}

function restartGame() {
    pauseScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    startGame();
}

function goToMainMenu() {
    gameState.isPlaying = false;
    clearInterval(gameState.timerInterval);
    document.body.classList.remove('game-active');
    document.getElementById('touch-controls').classList.add('hidden');
    
    // Hide menu button
    const menuBtn = document.getElementById('menu-btn');
    if (menuBtn) menuBtn.classList.add('hidden');

    // Clear enemies and lasers
    gameState.enemies.forEach(e => scene.remove(e));
    gameState.enemies = [];
    gameState.lasers.forEach(l => scene.remove(l));
    gameState.lasers = [];
    gameState.enemyLasers.forEach(l => scene.remove(l));
    gameState.enemyLasers = [];
    
    // Clear hoops
    hoops.forEach(h => scene.remove(h));
    hoops = [];
    
    // Show start screen
    gameoverScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    hud.classList.add('hidden');
    startScreen.classList.remove('hidden');
}

function endGame(survived) {
    gameState.isPlaying = false;
    clearInterval(gameState.timerInterval);
    document.exitPointerLock();
    document.body.classList.remove('game-active');
    document.getElementById('touch-controls').classList.add('hidden');
    
    // Hide menu button
    const menuBtn = document.getElementById('menu-btn');
    if (menuBtn) menuBtn.classList.add('hidden');

    hud.classList.add('hidden');
    gameoverScreen.classList.remove('hidden');

    // Check for new high score
    const isNewHighScore = checkAndUpdateHighScore(gameState.score);
    
    let title = survived ? 'TIME\'S UP!' : 'FLASH COOKED!';
    const titleEl = document.getElementById('gameover-title');
    
    if (isNewHighScore) {
        title = 'NEW HIGH SCORE!';
        titleEl.classList.add('new-highscore');
    } else {
        titleEl.classList.remove('new-highscore');
    }
    
    titleEl.textContent = title;
    document.getElementById('final-score').textContent = gameState.score;
    document.getElementById('final-hits').textContent = gameState.hits;

    const accuracy = gameState.shotsFired > 0 
        ? Math.round((gameState.hits / gameState.shotsFired) * 100) 
        : 0;
    document.getElementById('final-accuracy').textContent = accuracy + '%';
}

function shoot() {
    if (gameState.energy < 10) return;

    gameState.energy -= 10;
    gameState.shotsFired++;
    
    // Play laser sound
    playPlayerLaserSound();

    // Get shoot direction
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);

    // Raycast for hit detection - check walls and enemies
    raycaster.set(camera.position, direction);
    
    // Collect all hittable objects
    const hittableObjects = [];
    
    // Add enemies
    gameState.enemies.forEach(e => {
        e.traverse(child => {
            if (child.isMesh) hittableObjects.push(child);
        });
    });
    
    // Add walls and obstacles
    scene.traverse(obj => {
        if (obj.userData.isWall || obj.userData.isObstacle) {
            hittableObjects.push(obj);
        }
    });

    const intersects = raycaster.intersectObjects(hittableObjects);
    
    // Max laser range
    const maxLaserRange = 30;
    
    // Find what we hit first
    let hitDistance = maxLaserRange;
    let hitPoint = null;
    let hitEnemy = null;
    
    if (intersects.length > 0 && intersects[0].distance <= maxLaserRange) {
        const firstHit = intersects[0];
        hitDistance = firstHit.distance;
        hitPoint = firstHit.point;
        
        // Check if we hit an enemy (not a wall)
        let obj = firstHit.object;
        while (obj.parent && !obj.userData.isEnemy) {
            obj = obj.parent;
        }
        if (obj.userData.isEnemy) {
            hitEnemy = obj;
        }
    }

    // Create laser beam up to hit point or max range
    const laserLength = Math.min(hitDistance, maxLaserRange);
    const laserGeo = new THREE.CylinderGeometry(0.02, 0.02, laserLength, 8);
    const laserMat = new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        transparent: true,
        opacity: 0.8
    });
    const laser = new THREE.Mesh(laserGeo, laserMat);

    // Position laser from camera to hit point
    laser.position.copy(camera.position);
    laser.position.add(direction.clone().multiplyScalar(laserLength / 2));

    // Rotate laser to face direction
    laser.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);

    laser.userData.direction = direction;
    laser.userData.lifetime = 0.3;

    scene.add(laser);
    gameState.lasers.push(laser);

    // Handle enemy hit
    if (hitEnemy) {
        handleEnemyHit(hitEnemy, hitPoint);
    } else if (hitPoint) {
        // Hit a wall - create spark effect
        createWallHitEffect(hitPoint);
    }
    
    // Check for hoop hits in target practice mode
    if (gameMode === 'target') {
        checkHoopHits(camera.position, direction, maxLaserRange);
    }

    // Muzzle flash effect
    createMuzzleFlash();
}

function handleEnemyHit(enemy, hitPoint) {
    gameState.hits++;
    gameState.score += 100;

    // Play hit sound
    playHitSound();
    
    // Show hit marker
    showHitMarker();

    // Create hit particles
    createHitParticles(hitPoint);

    // Damage enemy
    enemy.userData.health -= 50;

    if (enemy.userData.health <= 0) {
        // Enemy eliminated
        gameState.score += 200;
        showMessage('+300 ' + enemy.userData.name + ' ELIMINATED!');
        respawnEnemy(enemy);
    } else {
        showMessage('+100 HIT ' + enemy.userData.name + '!');
    }

    updateHUD();
}

function createWallHitEffect(position) {
    // Create sparks when hitting walls
    for (let i = 0; i < 5; i++) {
        const sparkGeo = new THREE.SphereGeometry(0.03, 4, 4);
        const sparkMat = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 1
        });
        const spark = new THREE.Mesh(sparkGeo, sparkMat);
        spark.position.copy(position);
        spark.userData.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 5,
            Math.random() * 3,
            (Math.random() - 0.5) * 5
        );
        spark.userData.lifetime = 0.3;
        scene.add(spark);

        const animateSpark = () => {
            spark.userData.lifetime -= 0.016;
            if (spark.userData.lifetime <= 0) {
                scene.remove(spark);
                return;
            }
            spark.position.add(spark.userData.velocity.clone().multiplyScalar(0.016));
            spark.userData.velocity.y -= 5 * 0.016;
            spark.material.opacity = spark.userData.lifetime * 3;
            requestAnimationFrame(animateSpark);
        };
        animateSpark();
    }
}

function isValidSpawnPosition(x, z) {
    // Check arena bounds
    const bound = arenaSize / 2 - 2;
    if (Math.abs(x) > bound || Math.abs(z) > bound) {
        return false;
    }
    
    // Check distance from player
    const distToPlayer = Math.sqrt(
        Math.pow(camera.position.x - x, 2) +
        Math.pow(camera.position.z - z, 2)
    );
    if (distToPlayer < 10) {
        return false;
    }
    
    // Check collision with obstacles
    let collides = false;
    scene.traverse(obj => {
        if (collides) return;
        if (obj.userData.isObstacle) {
            const size = obj.userData.size || [2, 2, 2];
            const halfW = size[0] / 2 + 1;
            const halfD = size[2] / 2 + 1;
            
            if (Math.abs(x - obj.position.x) < halfW && 
                Math.abs(z - obj.position.z) < halfD) {
                collides = true;
            }
        }
    });
    
    return !collides;
}

function respawnEnemy(enemy) {
    // Find valid spawn position
    let spawnX, spawnZ;
    let attempts = 0;
    const maxAttempts = 50;
    
    do {
        spawnX = (Math.random() - 0.5) * 40;
        spawnZ = (Math.random() - 0.5) * 40;
        attempts++;
    } while (!isValidSpawnPosition(spawnX, spawnZ) && attempts < maxAttempts);
    
    // If we couldn't find a valid position, spawn at arena edge
    if (attempts >= maxAttempts) {
        const side = Math.floor(Math.random() * 4);
        switch(side) {
            case 0: spawnX = -20; spawnZ = (Math.random() - 0.5) * 30; break;
            case 1: spawnX = 20; spawnZ = (Math.random() - 0.5) * 30; break;
            case 2: spawnX = (Math.random() - 0.5) * 30; spawnZ = -20; break;
            case 3: spawnX = (Math.random() - 0.5) * 30; spawnZ = 20; break;
        }
    }

    enemy.position.set(spawnX, 1.2, spawnZ);
    enemy.userData.health = 100;
    
    // Give enemy a new unique name
    const oldName = enemy.userData.name;
    // Remove old name from used list so it can be reused later
    const nameIndex = usedNames.indexOf(oldName);
    if (nameIndex > -1) {
        usedNames.splice(nameIndex, 1);
    }
    
    // Get new name
    const newName = getRandomName();
    enemy.userData.name = newName;
    
    // Update abilities based on new name
    const abilities = getEnemyAbilities(newName);
    enemy.userData.abilities = abilities;
    
    // Update speed based on new abilities
    let speed = 1.5 + Math.random() * 1;
    if (abilities.fast) {
        speed = 3.5 + Math.random() * 1;
    } else if (abilities.slow) {
        speed = 0.8 + Math.random() * 0.5;
    }
    enemy.userData.speed = speed;
    
    // Update name tag
    if (enemy.userData.nameTag) {
        enemy.remove(enemy.userData.nameTag);
    }
    const newNameTag = createNameTag(newName);
    newNameTag.position.y = 2.5;
    enemy.add(newNameTag);
    enemy.userData.nameTag = newNameTag;
}

function createMuzzleFlash() {
    const flashGeo = new THREE.SphereGeometry(0.1, 8, 8);
    const flashMat = new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        transparent: true,
        opacity: 1
    });
    const flash = new THREE.Mesh(flashGeo, flashMat);

    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);

    flash.position.copy(camera.position);
    flash.position.add(dir.multiplyScalar(0.5));
    flash.position.y -= 0.2;

    flash.userData.lifetime = 0.1;
    scene.add(flash);

    // Remove after short time
    setTimeout(() => scene.remove(flash), 100);
}

function createHitParticles(position) {
    for (let i = 0; i < 10; i++) {
        const particleGeo = new THREE.SphereGeometry(0.05, 4, 4);
        const particleMat = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 1
        });
        const particle = new THREE.Mesh(particleGeo, particleMat);
        particle.position.copy(position);
        particle.userData.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 10,
            Math.random() * 5,
            (Math.random() - 0.5) * 10
        );
        particle.userData.lifetime = 0.5;
        scene.add(particle);

        // Animate and remove
        const animateParticle = () => {
            particle.userData.lifetime -= 0.016;
            if (particle.userData.lifetime <= 0) {
                scene.remove(particle);
                return;
            }
            particle.position.add(particle.userData.velocity.clone().multiplyScalar(0.016));
            particle.userData.velocity.y -= 9.8 * 0.016;
            particle.material.opacity = particle.userData.lifetime * 2;
            requestAnimationFrame(animateParticle);
        };
        animateParticle();
    }
}

function showHitMarker() {
    hitMarker.classList.remove('hidden');
    setTimeout(() => hitMarker.classList.add('hidden'), 200);
}

function showMessage(text) {
    const msg = document.createElement('div');
    msg.className = 'message-popup';
    msg.textContent = text;
    document.body.appendChild(msg);
    setTimeout(() => msg.remove(), 1000);
}

function showBigMessage(text) {
    const msg = document.createElement('div');
    msg.className = 'big-message-popup';
    msg.textContent = text;
    document.body.appendChild(msg);
    setTimeout(() => msg.remove(), 2000);
}

function showDamageOverlay() {
    damageOverlay.classList.remove('hidden');
    setTimeout(() => damageOverlay.classList.add('hidden'), 300);
}

// Check if a position collides with any obstacle
function checkObstacleCollision(x, z, radius) {
    let collides = false;
    let collisionNormal = new THREE.Vector3();
    
    scene.traverse(obj => {
        if (collides) return;
        if (obj.userData.isObstacle) {
            const size = obj.userData.size || [2, 2, 2];
            const halfW = size[0] / 2 + radius;
            const halfD = size[2] / 2 + radius;
            
            const dx = x - obj.position.x;
            const dz = z - obj.position.z;
            
            if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
                collides = true;
                // Calculate push direction
                if (Math.abs(dx) / halfW > Math.abs(dz) / halfD) {
                    collisionNormal.set(dx > 0 ? 1 : -1, 0, 0);
                } else {
                    collisionNormal.set(0, 0, dz > 0 ? 1 : -1);
                }
            }
        }
    });
    
    return { collides, normal: collisionNormal };
}

function updateEnemies(delta) {
    gameState.enemies.forEach(enemy => {
        // Update AI
        enemy.userData.moveTimer -= delta;
        enemy.userData.shootTimer -= delta;

        // Get direction to player
        const toPlayer = new THREE.Vector3();
        toPlayer.subVectors(camera.position, enemy.position);
        const distToPlayer = toPlayer.length();
        toPlayer.normalize();

        // Face player
        enemy.lookAt(camera.position.x, enemy.position.y, camera.position.z);

        // Get abilities
        const abilities = enemy.userData.abilities || {};

        // Movement AI
        if (enemy.userData.moveTimer <= 0) {
            enemy.userData.moveTimer = 2 + Math.random() * 2;

            // Hunter always follows player directly
            if (abilities.hunter) {
                enemy.userData.targetPosition.copy(camera.position);
            } else if (distToPlayer > 15) {
                // Move toward player
                enemy.userData.targetPosition.copy(camera.position);
                enemy.userData.targetPosition.add(new THREE.Vector3(
                    (Math.random() - 0.5) * 10,
                    0,
                    (Math.random() - 0.5) * 10
                ));
            } else if (distToPlayer < 8) {
                // Move away from player
                enemy.userData.targetPosition.copy(enemy.position);
                enemy.userData.targetPosition.sub(toPlayer.clone().multiplyScalar(10));
            } else {
                // Strafe
                const strafe = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x);
                strafe.multiplyScalar((Math.random() - 0.5) * 15);
                enemy.userData.targetPosition.copy(enemy.position).add(strafe);
            }

            // Clamp to arena
            enemy.userData.targetPosition.x = Math.max(-22, Math.min(22, enemy.userData.targetPosition.x));
            enemy.userData.targetPosition.z = Math.max(-22, Math.min(22, enemy.userData.targetPosition.z));
        }

        // Hunter constantly updates target to follow player
        if (abilities.hunter) {
            enemy.userData.targetPosition.copy(camera.position);
        }

        // Move toward target with wall avoidance
        const moveDir = new THREE.Vector3();
        moveDir.subVectors(enemy.userData.targetPosition, enemy.position);
        moveDir.y = 0;

        if (moveDir.length() > 0.5) {
            moveDir.normalize();
            
            // Calculate new position
            const newX = enemy.position.x + moveDir.x * enemy.userData.speed * delta;
            const newZ = enemy.position.z + moveDir.z * enemy.userData.speed * delta;
            
            // Ghost can walk through walls
            if (abilities.ghostWalk) {
                enemy.position.x = newX;
                enemy.position.z = newZ;
            } else {
                // Check for obstacle collision
                const collision = checkObstacleCollision(newX, newZ, 0.8);
                
                if (!collision.collides) {
                    // No collision, move normally
                    enemy.position.x = newX;
                    enemy.position.z = newZ;
                } else {
                    // Collision detected - slide along the wall
                    const slideDir = new THREE.Vector3();
                    
                    // Try sliding perpendicular to collision normal
                    if (Math.abs(collision.normal.x) > 0.5) {
                        // Hit wall on X axis, try moving on Z
                        slideDir.set(0, 0, moveDir.z);
                    } else {
                        // Hit wall on Z axis, try moving on X
                        slideDir.set(moveDir.x, 0, 0);
                    }
                    
                    if (slideDir.length() > 0.1) {
                        slideDir.normalize();
                        const slideX = enemy.position.x + slideDir.x * enemy.userData.speed * delta;
                        const slideZ = enemy.position.z + slideDir.z * enemy.userData.speed * delta;
                        
                        const slideCollision = checkObstacleCollision(slideX, slideZ, 0.8);
                        if (!slideCollision.collides) {
                            enemy.position.x = slideX;
                            enemy.position.z = slideZ;
                        }
                    }
                    
                    // Pick new target to go around obstacle
                    enemy.userData.moveTimer = 0;
                }
            }
            
            // Arena bounds
            enemy.position.x = Math.max(-23, Math.min(23, enemy.position.x));
            enemy.position.z = Math.max(-23, Math.min(23, enemy.position.z));
        }

        // Shooting AI - always shoot at player regardless of distance
        if (enemy.userData.shootTimer <= 0) {
            enemy.userData.shootTimer = 0.8 + Math.random() * 1.2;
            enemyShoot(enemy);
        }

    });
}

function enemyShoot(enemy) {
    // Play enemy laser sound
    playEnemyLaserSound();
    
    // Get abilities
    const abilities = enemy.userData.abilities || {};
    
    // Determine number of shots (Storm and Phoenix shoot 2)
    const numShots = abilities.dualShot ? 2 : 1;
    
    for (let shot = 0; shot < numShots; shot++) {
        // Create a bright visible laser
        const laserGeo = new THREE.BoxGeometry(0.15, 0.15, 2);
        
        // Stronger lasers for Titan and Apex (different color)
        const laserColor = abilities.strongLasers ? 0xff6600 : 0xff0000;
        const laserMat = new THREE.MeshBasicMaterial({
            color: laserColor,
            transparent: false
        });
        const laser = new THREE.Mesh(laserGeo, laserMat);

        // Get direction straight to player
        const startPos = enemy.position.clone();
        startPos.y = 1.5;
        
        const targetPos = camera.position.clone();
        
        const direction = new THREE.Vector3();
        direction.subVectors(targetPos, startPos);
        direction.normalize();

        // Small inaccuracy
        let inaccuracy = 0.08;
        // Sniper has better accuracy
        if (abilities.longRange) {
            inaccuracy = 0.03;
        }
        
        // For dual shot, spread the shots slightly
        if (abilities.dualShot) {
            const spreadAngle = (shot === 0 ? -0.05 : 0.05);
            direction.x += spreadAngle;
        }
        
        direction.x += (Math.random() - 0.5) * inaccuracy;
        direction.z += (Math.random() - 0.5) * inaccuracy;
        direction.normalize();

        // Start laser slightly in front of enemy
        laser.position.copy(startPos);
        laser.position.add(direction.clone().multiplyScalar(1.5));
        
        // Rotate laser to face direction
        laser.lookAt(laser.position.clone().add(direction));

        // Set laser properties based on abilities
        laser.userData.direction = direction.clone();
        
        // Sniper lasers go farther (longer lifetime)
        laser.userData.lifetime = abilities.longRange ? 15 : 8;
        
        // Sniper lasers are faster too
        laser.userData.speed = abilities.longRange ? 35 : 20;
        
        laser.userData.distanceTraveled = 0;
        
        // Mark strong lasers for extra damage
        laser.userData.strongLaser = abilities.strongLasers;

        scene.add(laser);
        gameState.enemyLasers.push(laser);
    }
}

function updateLasers(delta) {
    // Player lasers
    for (let i = gameState.lasers.length - 1; i >= 0; i--) {
        const laser = gameState.lasers[i];
        laser.userData.lifetime -= delta;

        if (laser.userData.lifetime <= 0) {
            scene.remove(laser);
            gameState.lasers.splice(i, 1);
            continue;
        }

        laser.material.opacity = laser.userData.lifetime / 0.3;
    }

    // Enemy lasers
    for (let i = gameState.enemyLasers.length - 1; i >= 0; i--) {
        const laser = gameState.enemyLasers[i];
        laser.userData.lifetime -= delta;

        if (laser.userData.lifetime <= 0) {
            scene.remove(laser);
            gameState.enemyLasers.splice(i, 1);
            continue;
        }

        // Move laser
        const moveSpeed = laser.userData.speed * delta;
        const moveAmount = laser.userData.direction.clone().multiplyScalar(moveSpeed);
        laser.position.add(moveAmount);
        laser.userData.distanceTraveled = (laser.userData.distanceTraveled || 0) + moveSpeed;

        // Check hit player (larger hit radius)
        const distToPlayer = laser.position.distanceTo(camera.position);
        if (distToPlayer < 1.5) {
            // Hit player - strong lasers (Titan, Apex) do more damage
            const damage = laser.userData.strongLaser ? 15 : 5;
            gameState.health -= damage;
            showDamageOverlay();
            scene.remove(laser);
            gameState.enemyLasers.splice(i, 1);

            if (gameState.health <= 0) {
                endGame(false);
            }

            updateHUD();
            continue;
        }

        // Check out of bounds
        if (Math.abs(laser.position.x) > 26 || Math.abs(laser.position.z) > 26) {
            scene.remove(laser);
            gameState.enemyLasers.splice(i, 1);
            continue;
        }

        // Check wall/obstacle collisions
        let hitWall = false;
        scene.traverse(obj => {
            if (hitWall) return;
            if (obj.userData.isObstacle || obj.userData.isWall) {
                const size = obj.userData.size || [2, 2, 2];
                const halfW = size[0] / 2 + 0.2;
                const halfD = size[2] / 2 + 0.2;
                
                // Check if laser is inside obstacle bounds
                if (Math.abs(laser.position.x - obj.position.x) < halfW &&
                    Math.abs(laser.position.z - obj.position.z) < halfD &&
                    laser.position.y < obj.position.y + size[1] / 2 + 1) {
                    hitWall = true;
                }
            }
        });

        if (hitWall) {
            createWallHitEffect(laser.position.clone());
            scene.remove(laser);
            gameState.enemyLasers.splice(i, 1);
        }
    }
}

function updatePlayer(delta) {
    if (!gameState.isPlaying || gameState.isPaused) return;

    // Also check pressedKeys and on-screen button flags as backup for Safari
    const isW = moveForward || pressedKeys.has('w') || pressedKeys.has(87);
    const isS = moveBackward || pressedKeys.has('s') || pressedKeys.has(83);
    const isA = moveLeft || pressedKeys.has('a') || pressedKeys.has(65) || moveLeft_flag;
    const isD = moveRight || pressedKeys.has('d') || pressedKeys.has(68) || moveRight_flag;

    // Get movement direction
    direction.z = Number(isW) - Number(isS);
    direction.x = Number(isD) - Number(isA);
    direction.normalize();

    const speed = isSprinting ? sprintSpeed : walkSpeed;

    // Apply movement relative to camera direction
    if (isW || isS) {
        velocity.z = direction.z * speed;
    } else {
        velocity.z = 0;
    }

    if (isA || isD) {
        velocity.x = direction.x * speed;
    } else {
        velocity.x = 0;
    }

    // Move player
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();

    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();

    right.crossVectors(forward, new THREE.Vector3(0, 1, 0));

    const movement = new THREE.Vector3();
    movement.add(forward.multiplyScalar(velocity.z * delta));
    movement.add(right.multiplyScalar(velocity.x * delta));

    // Check collision before moving - with sliding along walls
    let newX = camera.position.x + movement.x;
    let newZ = camera.position.z + movement.z;

    // Arena bounds
    const bound = arenaSize / 2 - 1;
    newX = Math.max(-bound, Math.min(bound, newX));
    newZ = Math.max(-bound, Math.min(bound, newZ));

    // Sliding obstacle collision - check X and Z separately for smoother movement
    const collisionPadding = 0.3; // Reduced padding for less sensitivity
    
    scene.traverse(obj => {
        if (obj.userData.isObstacle) {
            const size = obj.userData.size;
            const halfW = size[0] / 2 + collisionPadding;
            const halfD = size[2] / 2 + collisionPadding;
            const halfH = size[1] / 2;
            
            // Only check if player is at obstacle height
            if (camera.position.y < obj.position.y + halfH + 0.5) {
                // Check X collision
                if (Math.abs(newX - obj.position.x) < halfW && 
                    Math.abs(camera.position.z - obj.position.z) < halfD) {
                    // Push player out on X axis
                    if (newX > obj.position.x) {
                        newX = obj.position.x + halfW;
                    } else {
                        newX = obj.position.x - halfW;
                    }
                }
                
                // Check Z collision
                if (Math.abs(newZ - obj.position.z) < halfD && 
                    Math.abs(newX - obj.position.x) < halfW) {
                    // Push player out on Z axis
                    if (newZ > obj.position.z) {
                        newZ = obj.position.z + halfD;
                    } else {
                        newZ = obj.position.z - halfD;
                    }
                }
            }
        }
    });

    camera.position.x = newX;
    camera.position.z = newZ;

    // Handle jumping
    if (isJumping) {
        jumpVelocity -= gravity * delta;
        camera.position.y += jumpVelocity * delta;
        
        // Check if landed
        if (camera.position.y <= playerHeight) {
            camera.position.y = playerHeight;
            isJumping = false;
            jumpVelocity = 0;
        }
    }

    // Regenerate energy
    gameState.energy = Math.min(100, gameState.energy + 20 * delta);
    updateHUD();
}

// Decorations removed

function updateMinimap() {
    const canvas = document.getElementById('minimap');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    const scale = width / arenaSize; // Scale factor to fit arena in minimap
    
    // Clear canvas
    ctx.fillStyle = 'rgba(10, 10, 26, 0.9)';
    ctx.fillRect(0, 0, width, height);
    
    // Draw grid
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
        const pos = (i / 10) * width;
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, height);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, pos);
        ctx.lineTo(width, pos);
        ctx.stroke();
    }
    
    // Draw arena border
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, width - 4, height - 4);
    
    // Draw obstacles
    ctx.fillStyle = 'rgba(42, 42, 78, 0.8)';
    scene.traverse(obj => {
        if (obj.userData.isObstacle) {
            const x = (obj.position.x + arenaSize / 2) * scale;
            const z = (obj.position.z + arenaSize / 2) * scale;
            const size = obj.userData.size;
            const w = size[0] * scale;
            const h = size[2] * scale;
            ctx.fillRect(x - w / 2, z - h / 2, w, h);
        }
    });
    
    // Draw enemies or hoops depending on mode
    if (gameMode === 'battle') {
        gameState.enemies.forEach(enemy => {
            const x = (enemy.position.x + arenaSize / 2) * scale;
            const z = (enemy.position.z + arenaSize / 2) * scale;
            
            // Enemy dot
            ctx.beginPath();
            ctx.arc(x, z, 4, 0, Math.PI * 2);
            ctx.fillStyle = '#ff0066';
            ctx.fill();
            
            // Enemy glow
            ctx.beginPath();
            ctx.arc(x, z, 6, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255, 0, 102, 0.5)';
            ctx.lineWidth = 2;
            ctx.stroke();
        });
    } else if (gameMode === 'target') {
        hoops.forEach(hoop => {
            const x = (hoop.position.x + arenaSize / 2) * scale;
            const z = (hoop.position.z + arenaSize / 2) * scale;
            
            if (hoop.userData.hit) {
                // Faded dot for hit hoops
                ctx.beginPath();
                ctx.arc(x, z, 3, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(100, 100, 100, 0.3)';
                ctx.fill();
            } else {
                // Glowing ring for active hoops
                const color = hoop.userData.color === 0x00ffff ? '#00ffff' : '#ff00ff';
                const glowColor = hoop.userData.color === 0x00ffff ? 'rgba(0, 255, 255, 0.3)' : 'rgba(255, 0, 255, 0.3)';
                
                // Outer glow
                ctx.beginPath();
                ctx.arc(x, z, 8, 0, Math.PI * 2);
                ctx.fillStyle = glowColor;
                ctx.fill();
                
                // Main dot
                ctx.beginPath();
                ctx.arc(x, z, 5, 0, Math.PI * 2);
                ctx.fillStyle = color;
                ctx.fill();
                
                // Inner bright center
                ctx.beginPath();
                ctx.arc(x, z, 2, 0, Math.PI * 2);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
            }
        });
    }
    
    // Draw player
    const playerX = (camera.position.x + arenaSize / 2) * scale;
    const playerZ = (camera.position.z + arenaSize / 2) * scale;
    
    // Player direction indicator
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    // Calculate angle - on minimap, +Z is down, +X is right
    const angle = Math.atan2(dir.x, dir.z);
    
    ctx.save();
    ctx.translate(playerX, playerZ);
    ctx.rotate(angle);
    
    // Draw player triangle - point facing down (+Z direction on minimap)
    ctx.beginPath();
    ctx.moveTo(0, 8);    // Point of arrow (facing direction)
    ctx.lineTo(-5, -5);  // Back left
    ctx.lineTo(5, -5);   // Back right
    ctx.closePath();
    ctx.fillStyle = '#00ffff';
    ctx.fill();
    
    // Player glow
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    ctx.restore();
}

function updateHUD() {
    scoreDisplay.textContent = gameState.score;
    hitsDisplay.textContent = gameState.hits;

    const minutes = Math.floor(gameState.timeLeft / 60);
    const seconds = gameState.timeLeft % 60;
    timerDisplay.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;

    healthFill.style.width = `${gameState.health}%`;
    ammoFill.style.width = `${gameState.energy}%`;

    // Color health bar based on health
    if (gameState.health < 30) {
        healthFill.style.background = 'linear-gradient(90deg, #f00, #f60)';
    } else if (gameState.health < 60) {
        healthFill.style.background = 'linear-gradient(90deg, #f60, #ff0)';
    } else {
        healthFill.style.background = 'linear-gradient(90deg, #0ff, #0f0)';
    }
}

function animate() {
    requestAnimationFrame(animate);

    const time = performance.now();
    const delta = (time - prevTime) / 1000;
    prevTime = time;

    if (gameState.isPlaying && !gameState.isPaused) {
        updatePlayer(delta);
        
        if (gameMode === 'battle') {
            updateEnemies(delta);
        } else if (gameMode === 'target') {
            updateHoops(time);
        }
        
        updateLasers(delta);
        updateMinimap();
    }

    renderer.render(scene, camera);
}

// Initialize game when DOM is ready
window.addEventListener('DOMContentLoaded', () => {
    try {
        init();
        loadHighScores();
        console.log('Game initialized successfully');
    } catch (error) {
        console.error('Error initializing game:', error);
        alert('Error starting game: ' + error.message);
    }
});
