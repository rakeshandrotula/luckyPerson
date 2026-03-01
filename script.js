/**
 * Lucky Person Picker
 * Handles wheel logic, local storage, and UI interactions.
 */

// --- Configuration ---
const STORAGE_KEY = 'lucky_person_entries';
const COLORS = [
    '#263B68', // Experian UK Navy
    '#672078', // Deep Purple
    '#E52079', // Vibrant Pink
    '#1D4F91', // Medium Blue
    '#9C27B0', // Purple Accent
    '#F6BF33', // Experian Gold (Accent)
    '#40B4E5', // Light Blue
    '#D81B60'  // Berry Pink
];

// --- State ---
let entries = [];
let isSpinning = false;
let currentRotation = 0; // Degrees
let spinVelocity = 0;
let animationId = null;

// --- DOM Elements ---
const canvas = document.getElementById('wheelCanvas');
const ctx = canvas.getContext('2d');
const namesInput = document.getElementById('namesInput');
const spinBtn = document.getElementById('spinBtn');
const shuffleBtn = document.getElementById('shuffleBtn');
const sortBtn = document.getElementById('sortBtn');
const entryCountLabel = document.getElementById('entryCount');
const currentWinnerDisplay = document.getElementById('currentWinner'); // Optional real-time display

const resultModal = document.getElementById('resultModal');
const winnerNameEl = document.getElementById('winnerName');
const closeModalBtn = document.getElementById('closeModal');
const spinAgainBtn = document.getElementById('spinAgainBtn');
const removeWinnerBtn = document.getElementById('removeWinnerBtn');

// Share Modal Elements
const shareListBtn = document.getElementById('shareListBtn');
const shareModal = document.getElementById('shareModal');
const closeShareModalBtn = document.getElementById('closeShareModal');
const shareUrlInput = document.getElementById('shareUrlInput');
const copyShareUrlBtn = document.getElementById('copyShareUrlBtn');
const shareWhatsapp = document.getElementById('shareWhatsapp');
const shareTwitter = document.getElementById('shareTwitter');
const shareLinkedin = document.getElementById('shareLinkedin');
const shareEmail = document.getElementById('shareEmail');

// --- Firebase Initialization ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDoc, doc, setDoc } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyCYcFri_xqx6eJCLkSsuI_-gkU-0Kf1o3M",
    authDomain: "lucky-person-e5a50.firebaseapp.com",
    projectId: "lucky-person-e5a50",
    storageBucket: "lucky-person-e5a50.firebasestorage.app",
    messagingSenderId: "46546109056",
    appId: "1:46546109056:web:26f1725440c9c99ddadc65"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// --- Initialization ---
async function init() {
    await checkUrlForId(); // Load from Firebase if URL has ID
    resizeCanvas();
    window.addEventListener('resize', () => {
        resizeCanvas();
        drawWheel();
    });

    // Event Listeners
    namesInput.addEventListener('input', handleInput);
    spinBtn.addEventListener('click', startSpin);
    shuffleBtn.addEventListener('click', shuffleEntries);
    sortBtn.addEventListener('click', sortEntries);

    // Theme Toggle
    const themeToggleBtn = document.getElementById('themeToggle');
    if (themeToggleBtn) { // Safety check
        themeToggleBtn.addEventListener('click', toggleTheme);
    }

    // Load persisted theme
    const savedTheme = localStorage.getItem('lucky_person_theme');
    if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        document.body.classList.add('dark-mode');
    }
    updateThemeIcon();

    closeModalBtn.addEventListener('click', hideModal);
    spinAgainBtn.addEventListener('click', hideModal);
    removeWinnerBtn.addEventListener('click', removeWinnerAndClose);

    // Share feature listeners
    if (shareListBtn) shareListBtn.addEventListener('click', openShareModal);
    if (closeShareModalBtn) closeShareModalBtn.addEventListener('click', hideShareModal);
    if (copyShareUrlBtn) copyShareUrlBtn.addEventListener('click', copyShareUrl);

    if (shareWhatsapp) shareWhatsapp.addEventListener('click', () => shareToNetwork('whatsapp'));
    if (shareTwitter) shareTwitter.addEventListener('click', () => shareToNetwork('twitter'));
    if (shareLinkedin) shareLinkedin.addEventListener('click', () => shareToNetwork('linkedin'));
    if (shareEmail) shareEmail.addEventListener('click', () => shareToNetwork('email'));

    drawWheel();
}

function toggleTheme() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    localStorage.setItem('lucky_person_theme', isDark ? 'dark' : 'light');
    updateThemeIcon();
}

function updateThemeIcon() {
    const isDark = document.body.classList.contains('dark-mode');
    const sunIcon = document.querySelector('.sun-icon');
    const moonIcon = document.querySelector('.moon-icon');

    if (sunIcon && moonIcon) {
        if (isDark) {
            sunIcon.classList.remove('hidden');
            moonIcon.classList.add('hidden');
        } else {
            sunIcon.classList.add('hidden');
            moonIcon.classList.remove('hidden');
        }
    }
}

// --- Data Management ---
async function checkUrlForId() {
    const urlParams = new URLSearchParams(window.location.search);
    const id = urlParams.get('id');

    if (id) {
        try {
            const docRef = doc(db, "shared_lists", id);
            const docSnap = await getDoc(docRef);

            if (docSnap.exists()) {
                entries = docSnap.data().names;
                namesInput.value = entries.join('\n');
                updateUI();
                return; // Successfully loaded from Firebase
            } else {
                alert("Shared list not found or expired. Loading your saved local list instead.");
                // Remove ID from URL since it's invalid
                window.history.replaceState({}, document.title, window.location.pathname);
            }
        } catch (error) {
            console.error("Error fetching shared list:", error);
            alert("Could not load shared list. Loading your saved local list instead.");
        }
    }

    // Default to local storage if no ID or loading failed
    loadEntries();
}

function loadEntries() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
        entries = JSON.parse(stored);
        namesInput.value = entries.join('\n');
    } else {
        // Default entries for first-time users
        entries = ['Spiderman', 'Rambo', 'Superman', 'Wonder Woman', 'Antman', 'Hulk', 'Black Panther', 'Black Widow'];
        namesInput.value = entries.join('\n');
        saveEntries();
    }
    updateUI();
}

function saveEntries() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    // Clear the ?id= parameter if the user modifies an imported list
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('id')) {
        window.history.replaceState({}, document.title, window.location.pathname);
    }
    updateUI();
}

function handleInput() {
    const text = namesInput.value;
    // Split by new lines, filter empty strings
    entries = text.split('\n').map(s => s.trim()).filter(s => s.length > 0);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); // Sync without full UI reload to keep cursor
    updateUI(false); // Don't reload text area from state to avoid cursor jumping
    drawWheel();
}

function updateUI(updateInput = true) {
    entryCountLabel.textContent = `${entries.length} entries`;
    if (entries.length < 2) {
        spinBtn.disabled = true;
        spinBtn.title = "Add at least 2 names to spin";
    } else {
        spinBtn.disabled = false;
        spinBtn.title = "";
    }

    if (updateInput) {
        namesInput.value = entries.join('\n');
    }
}

function shuffleEntries() {
    for (let i = entries.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [entries[i], entries[j]] = [entries[j], entries[i]];
    }
    saveEntries();
    drawWheel();
}

function sortEntries() {
    entries.sort((a, b) => a.localeCompare(b));
    saveEntries();
    drawWheel();
}

// --- Wheel Rendering ---
function resizeCanvas() {
    const container = canvas.parentElement;
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
}

function drawWheel() {
    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(centerX, centerY) - 10; // Padding

    ctx.clearRect(0, 0, width, height);

    if (entries.length === 0) {
        return;
    }

    const sliceAngle = (2 * Math.PI) / entries.length;

    // Draw Segments
    for (let i = 0; i < entries.length; i++) {
        const startAngle = currentRotation + (i * sliceAngle);
        const endAngle = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, endAngle);
        ctx.closePath();

        ctx.fillStyle = COLORS[i % COLORS.length];
        ctx.fill();
        ctx.stroke();

        // Check if this segment is active (under the pointer at 0/360 degrees, which is 3 o'clock in Canvas 0)
        // Adjust for pointer position: Pointer is at 0 degrees (Right side)
        // Actually, let's normalize the logic. Canvas 0 is 3 o'clock.
        // Our pointer is at 3 o'clock (Right). 
        // So we just need to render text.

        // Draw Text
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(startAngle + sliceAngle / 2);
        ctx.textAlign = "right";
        ctx.fillStyle = "#fff";
        ctx.font = "bold 16px sans-serif";
        // Adaptive font size
        if (entries.length > 20) ctx.font = "bold 12px sans-serif";
        if (entries.length > 40) ctx.font = "bold 10px sans-serif";

        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = 4;
        ctx.fillText(entries[i], radius - 20, 5);
        ctx.restore();
    }
}

// --- Animation & Physics ---
function startSpin() {
    if (isSpinning || entries.length < 2) return;

    isSpinning = true;
    spinBtn.disabled = true;
    namesInput.disabled = true;

    // Physics variables
    // Initial velocity: Random between 20 and 40
    spinVelocity = Math.random() * 20 + 20;

    // Decay: Random between 0.98 and 0.99 for variable spin times
    // Ensure it eventually stops
    const decay = 0.985 + Math.random() * 0.005;

    function animate() {
        spinVelocity *= decay; // Decelerate

        if (spinVelocity < 0.05) {
            // Stop
            spinVelocity = 0;
            isSpinning = false;
            spinBtn.disabled = false;
            namesInput.disabled = false;
            cancelAnimationFrame(animationId);
            determineWinner();
            return;
        }

        currentRotation += (spinVelocity * Math.PI / 180); // Convert degrees to radians
        // Normalize rotation to keep it manageable
        if (currentRotation >= 2 * Math.PI) {
            currentRotation -= 2 * Math.PI;
        }

        drawWheel();
        animationId = requestAnimationFrame(animate);
    }

    animate();
}

function determineWinner() {
    // The pointer is at 0 radians (3 o'clock in standard canvas arc)
    // We need to find which segment covers 0 radians *relative to the rotation*.
    // However, the wheel rotates clockwise (positive angle).
    // The segment at the pointer is actually effectively "moving back" relative to 0.

    // Let's simplify:
    // Angle of a segment Start = Rotation + (Index * Slice)
    // We want the segment where Start <= 0 (mod 2PI) <= End
    // Normalizing angles is tricky.

    // Easier approach:
    // Total Rotation % 2PI gives us the offset of the first segment from 0.
    // If we calculate the total angle required to put the pointer at index i:
    // Angle = - (i * slice + slice/2)

    // Let's reverse engineer:
    // Pointer is at 0 (or 2PI).
    // Find index i such that:
    // (Rotation + i*Slice) <= 2PI && (Rotation + (i+1)*Slice) >= 2PI
    // Normalized to [0, 2PI)

    const sliceAngle = (2 * Math.PI) / entries.length;
    // Normalize currentRotation to [0, 2PI)
    let normalizedRotation = currentRotation % (2 * Math.PI);
    if (normalizedRotation < 0) normalizedRotation += 2 * Math.PI;

    // The "Angle of Start Index 0" is normalizedRotation.
    // We want to find which index `i` crosses the 0-degree line (Pointer).
    // Since 0 degrees is the pointer:
    // The wheel rotates clockwise. The segment passing the pointer is determining by:
    // (normalizedRotation + i * sliceAngle) % 2PI

    // Actually, simpler logic:
    // Imagine the wheel is static at 0. Pointer rotates Counter-Clockwise by `normalizedRotation`.
    // The pointer effectively lands at `2PI - normalizedRotation`.

    const pointerAngle = (2 * Math.PI - normalizedRotation) % (2 * Math.PI);
    const winningIndex = Math.floor(pointerAngle / sliceAngle);

    showWinner(entries[winningIndex]);
}

// --- Modal & Results ---
function showWinner(name) {
    winnerNameEl.textContent = name;
    resultModal.classList.remove('hidden');
    fireConfetti();
}

function hideModal() {
    resultModal.classList.add('hidden');
}

function removeWinnerAndClose() {
    const winner = winnerNameEl.textContent;
    const index = entries.indexOf(winner);
    if (index > -1) {
        entries.splice(index, 1);
        saveEntries();
        drawWheel();
    }
    hideModal();
}

// --- Share Feature ---
async function openShareModal() {
    if (entries.length < 2) {
        alert("Add at least 2 names before sharing.");
        return;
    }

    // Show loading text in inputs/buttons
    shareListBtn.disabled = true;
    shareListBtn.textContent = 'Generating Link...';

    try {
        // Generate a short ID (6 characters)
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let shortId = '';
        for (let i = 0; i < 6; i++) {
            shortId += chars.charAt(Math.floor(Math.random() * chars.length));
        }

        // Save to Firebase using the custom short ID
        const docRef = doc(db, "shared_lists", shortId);
        await setDoc(docRef, {
            names: entries,
            createdAt: new Date()
        });

        // Construct standard URL
        const shareUrl = `${window.location.origin}${window.location.pathname}?id=${shortId}`;

        // Show modal and update input
        shareUrlInput.value = shareUrl;
        shareModal.classList.remove('hidden');

    } catch (e) {
        console.error("Error adding document: ", e);
        alert("Failed to share list. Please try again.");
    } finally {
        shareListBtn.disabled = false;
        shareListBtn.innerHTML = `
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/>
            </svg>
            Share List`;
    }
}

function hideShareModal() {
    shareModal.classList.add('hidden');
    copyShareUrlBtn.textContent = 'Copy';
}

function copyShareUrl() {
    shareUrlInput.select();
    shareUrlInput.setSelectionRange(0, 99999); /* For mobile devices */

    navigator.clipboard.writeText(shareUrlInput.value).then(() => {
        copyShareUrlBtn.textContent = 'Copied!';
        setTimeout(() => {
            copyShareUrlBtn.textContent = 'Copy';
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy text: ', err);
    });
}

function shareToNetwork(network) {
    const url = encodeURIComponent(shareUrlInput.value);
    const text = encodeURIComponent("Check out this list on the Lucky Person Picker! Spin the wheel to pick a winner.");
    let shareLink = "";

    switch (network) {
        case 'whatsapp':
            shareLink = `https://api.whatsapp.com/send?text=${text}%0A${url}`;
            break;
        case 'twitter':
            shareLink = `https://twitter.com/intent/tweet?text=${text}&url=${url}`;
            break;
        case 'linkedin':
            shareLink = `https://www.linkedin.com/sharing/share-offsite/?url=${url}`;
            break;
        case 'email':
            shareLink = `mailto:?subject=Lucky Person Picker List&body=${text}%0A%0A${url}`;
            break;
    }

    if (shareLink) {
        window.open(shareLink, '_blank', 'width=600,height=400');
    }
}

function fireConfetti() {
    const colors = ['#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', '#2196f3', '#03a9f4', '#00bcd4', '#009688', '#4CAF50', '#8BC34A', '#CDDC39', '#FFEB3B', '#FFC107', '#FF9800', '#FF5722'];
    const container = document.getElementById('confettiDetails');
    container.innerHTML = ''; // Clear previous

    for (let i = 0; i < 100; i++) {
        const confetti = document.createElement('div');
        confetti.classList.add('confetti');

        // Random properties
        const bg = colors[Math.floor(Math.random() * colors.length)];
        const left = Math.random() * 100 + '%';
        const animDuration = Math.random() * 3 + 2 + 's';
        const animDelay = Math.random() * 2 + 's';

        confetti.style.backgroundColor = bg;
        confetti.style.left = left;
        confetti.style.animationDuration = animDuration;
        confetti.style.animationDelay = animDelay;

        container.appendChild(confetti);
    }
}

// Start
init();
