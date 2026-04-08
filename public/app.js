// Global variables
let currentUser = null;
let selectedRole = null;
let socket = null;
let levels = [];
let allStudents = [];
let isRendering = false; // Flag to prevent duplicate rendering
let currentPage = 1;
let studentsPerPage = 20;
let pagination = null;

// Initialize socket connection
socket = io();

// Socket event listeners
socket.on('progress_update', (data) => {
    console.log('Progress update received:', data);
    if (currentUser && currentUser.role === 'admin') {
        refreshStudents();
    } else if (currentUser && currentUser.role === 'student') {
        loadStudentProgress();
    }
});

socket.on('student_reset', (data) => {
    console.log('Student reset received:', data);
    if (currentUser && currentUser.role === 'admin') {
        refreshStudents();
    }
});

socket.on('connection_update', (data) => {
    console.log('Connection update received:', data);
    if (currentUser && currentUser.role === 'admin') {
        updateSystemStatus();
    }
});

socket.on('student_count_update', (data) => {
    console.log('Student count update received:', data);
    if (currentUser && currentUser.role === 'admin') {
        updateSystemStatusWithNewData(data);
    }
});

// Role selection
function selectRole(role) {
    selectedRole = role;
    
    // Update button styles
    document.querySelectorAll('.role-btn').forEach(btn => {
        btn.classList.remove('bg-white/40', 'ring-2', 'ring-white');
        btn.classList.add('bg-white/20');
    });
    
    const selectedBtn = role === 'student' ? document.getElementById('studentBtn') : document.getElementById('adminBtn');
    selectedBtn.classList.remove('bg-white/20');
    selectedBtn.classList.add('bg-white/40', 'ring-2', 'ring-white');
    
    // Enable login button if name is entered
    const nameInput = document.getElementById('nameInput').value.trim();
    document.getElementById('loginBtn').disabled = !nameInput;
}

// Name input handler
document.getElementById('nameInput').addEventListener('input', (e) => {
    const name = e.target.value.trim();
    document.getElementById('loginBtn').disabled = !name || !selectedRole;
});

// Login function
async function login() {
    const name = document.getElementById('nameInput').value.trim();
    
    console.log('Login attempt:', { name, role: selectedRole });
    
    if (!name || !selectedRole) {
        showNotification('Please enter your name and select a role', 'error');
        return;
    }
    
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ name, role: selectedRole })
        });
        
        console.log('Login response status:', response.status);
        
        const data = await response.json();
        console.log('Login response data:', data);
        
        if (response.ok) {
            currentUser = data.user;
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            
            console.log('Login successful, user:', currentUser);
            
            if (selectedRole === 'student') {
                showStudentDashboard();
            } else {
                showAdminDashboard();
            }
        } else {
            console.error('Login failed:', data.error);
            showNotification(data.error || 'Login failed', 'error');
        }
    } catch (error) {
        console.error('Login error:', error);
        showNotification('Login failed. Please try again.', 'error');
    }
}

// Logout function
function logout() {
    currentUser = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('studentDashboard').classList.add('hidden');
    document.getElementById('adminDashboard').classList.add('hidden');
    
    // Reset login form
    document.getElementById('nameInput').value = '';
    document.getElementById('loginBtn').disabled = true;
    selectedRole = null;
    
    document.querySelectorAll('.role-btn').forEach(btn => {
        btn.classList.remove('bg-white/40', 'ring-2', 'ring-white');
        btn.classList.add('bg-white/20');
    });
}

// Show student dashboard
function showStudentDashboard() {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('studentDashboard').classList.remove('hidden');
    document.getElementById('adminDashboard').classList.add('hidden');
    
    document.getElementById('studentName').textContent = currentUser.name;
    
    loadLevels();
    loadStudentProgress();
}

// Show admin dashboard
function showAdminDashboard() {
    console.log('Showing admin dashboard...');
    
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('studentDashboard').classList.add('hidden');
    document.getElementById('adminDashboard').classList.remove('hidden');
    
    console.log('Dashboard elements updated, loading students...');
    
    loadStudents();
    loadLevels();
    updateSystemStatus();
}

// Update system status with new data
function updateSystemStatusWithNewData(data) {
    console.log('Updating system status with new data:', data);
    
    document.getElementById('totalStudents').textContent = data.totalStudents;
    document.getElementById('activeStudents').textContent = data.activeConnections;
    document.getElementById('capacityPercentage').textContent = data.capacityPercentage + '%';
    document.getElementById('availableSlots').textContent = data.availableSlots;
    
    // Update capacity bar
    const capacityBar = document.getElementById('capacityBar');
    const capacityBarText = document.getElementById('capacityBarText');
    capacityBar.style.width = data.capacityPercentage + '%';
    capacityBarText.textContent = data.capacityPercentage + '%';
    
    // Change bar color based on capacity
    if (data.capacityPercentage > 80) {
        capacityBar.className = capacityBar.className.replace(/from-\w+-400 to-\w+-400/, 'from-red-400 to-orange-400');
    } else if (data.capacityPercentage > 60) {
        capacityBar.className = capacityBar.className.replace(/from-\w+-400 to-\w+-400/, 'from-yellow-400 to-orange-400');
    } else {
        capacityBar.className = capacityBar.className.replace(/from-\w+-400 to-\w+-400/, 'from-green-400 to-blue-400');
    }
    
    // Show notification for new student
    if (data.totalStudents > 0) {
        showNotification(`New student joined! Total: ${data.totalStudents}`, 'info');
    }
}

// Update system status
async function updateSystemStatus() {
    try {
        const response = await fetch('/api/system/status');
        const status = await response.json();
        
        document.getElementById('totalStudents').textContent = status.totalStudents;
        document.getElementById('activeStudents').textContent = status.activeConnections;
        document.getElementById('capacityPercentage').textContent = status.capacityPercentage + '%';
        document.getElementById('availableSlots').textContent = status.availableSlots;
        
        // Update capacity bar
        const capacityBar = document.getElementById('capacityBar');
        const capacityBarText = document.getElementById('capacityBarText');
        capacityBar.style.width = status.capacityPercentage + '%';
        capacityBarText.textContent = status.capacityPercentage + '%';
        
        // Change bar color based on capacity
        if (status.capacityPercentage > 80) {
            capacityBar.className = capacityBar.className.replace(/from-\w+-400 to-\w+-400/, 'from-red-400 to-orange-400');
        } else if (status.capacityPercentage > 60) {
            capacityBar.className = capacityBar.className.replace(/from-\w+-400 to-\w+-400/, 'from-yellow-400 to-orange-400');
        } else {
            capacityBar.className = capacityBar.className.replace(/from-\w+-400 to-\w+-400/, 'from-green-400 to-blue-400');
        }
        
    } catch (error) {
        console.error('Error updating system status:', error);
    }
}

// Change page
function changePage(direction) {
    const newPage = currentPage + direction;
    if (newPage >= 1 && pagination && newPage <= pagination.totalPages) {
        currentPage = newPage;
        loadStudents();
    }
}

// Update pagination controls
function updatePaginationControls() {
    if (!pagination) return;
    
    document.getElementById('pageInfo').textContent = `Page ${pagination.page} of ${pagination.totalPages}`;
    document.getElementById('showingFrom').textContent = ((pagination.page - 1) * pagination.limit) + 1;
    document.getElementById('showingTo').textContent = Math.min(pagination.page * pagination.limit, pagination.total);
    document.getElementById('totalRecords').textContent = pagination.total;
    
    document.getElementById('prevPageBtn').disabled = !pagination.hasPrev;
    document.getElementById('nextPageBtn').disabled = !pagination.hasNext;
}

// Load levels
async function loadLevels() {
    console.log('loadLevels called');
    try {
        const response = await fetch('/api/levels');
        const newLevels = await response.json();
        
        console.log('Fetched levels from API:', newLevels.length, 'levels');
        console.log('Current levels array:', levels.length, 'levels');
        
        // Clear levels array and set fresh data
        levels = [];
        
        // Final safeguard: remove any duplicates by ID
        const uniqueLevels = new Map();
        newLevels.forEach(level => {
          if (!uniqueLevels.has(level.id)) {
            uniqueLevels.set(level.id, level);
          }
        });
        
        levels = Array.from(uniqueLevels.values());
        console.log('Levels deduplicated, final count:', levels.length);
        
        // Fetch total levels count from API
        try {
            const countResponse = await fetch('/api/levels/count');
            const countData = await countResponse.json();
            console.log('Total levels from API:', countData.totalLevels);
            
            if (currentUser && currentUser.role === 'student') {
                // Don't render here, let loadStudentProgress handle it
                await loadStudentProgress();
            }
        } catch (countError) {
            console.error('Error fetching levels count:', countError);
        }
    } catch (error) {
        console.error('Error loading levels:', error);
        showNotification('Failed to load levels', 'error');
    }
}

// Load student progress
async function loadStudentProgress() {
    if (!currentUser || currentUser.role !== 'student') return;
    
    try {
        const response = await fetch(`/api/student/progress/${currentUser.id}`);
        const progress = await response.json();
        
        updateStudentStats(progress);
        renderLevelsGrid(progress);
        loadCurrentLevel();
    } catch (error) {
        console.error('Error loading student progress:', error);
        showNotification('Failed to load progress', 'error');
    }
}

// Load current level information
async function loadCurrentLevel() {
    if (!currentUser || currentUser.role !== 'student') return;
    
    try {
        const response = await fetch(`/api/student/current-level/${currentUser.id}`);
        const data = await response.json();
        
        if (data.currentLevel) {
            const unlockedCount = await getUnlockedLevelsCount();
            
            document.getElementById('currentLevelInfo').innerHTML = `
                <div class="bg-white/10 rounded-lg p-4 mb-6">
                    <h3 class="text-lg font-semibold text-white mb-2">Current Focus</h3>
                    <div class="flex items-center space-x-3">
                        <div class="w-12 h-12 rounded-full bg-yellow-500 bg-opacity-20 flex items-center justify-center">
                            <i class="fas fa-star text-yellow-400"></i>
                        </div>
                        <div>
                            <p class="text-white font-medium">${data.currentLevel.name}</p>
                            <p class="text-white/60 text-sm">Level ${data.currentLevel.order_index} of ${unlockedCount}</p>
                        </div>
                    </div>
                    <div class="mt-3">
                        <div class="w-full bg-white/20 rounded-full h-2">
                            <div class="bg-gradient-to-r from-yellow-400 to-orange-400 h-2 rounded-full transition-all duration-500" style="width: ${(data.maxCompletedIndex / unlockedCount) * 100}%"></div>
                        </div>
                        <p class="text-white/60 text-sm mt-1">${data.maxCompletedIndex} of ${unlockedCount} levels completed</p>
                        <p class="text-green-400 text-sm mt-1">
                            <i class="fas fa-unlock mr-1"></i>${unlockedCount} of ${unlockedCount} levels unlocked
                        </p>
                    </div>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error loading current level:', error);
    }
}

// Check if level is unlocked
async function isLevelUnlocked(levelId) {
    if (!currentUser || currentUser.role !== 'student') return true;
    
    try {
        const response = await fetch(`/api/student/level-unlocked/${currentUser.id}/${levelId}`);
        const data = await response.json();
        return data.unlocked;
    } catch (error) {
        console.error('Error checking level unlock:', error);
        return false;
    }
}

// Update student statistics
function updateStudentStats(progress) {
    const total = levels.length;
    const completed = progress.filter(p => p.status === 'completed').length;
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
    
    // Show current maximum unlocked level instead of total levels
    const currentMaxLevel = Math.max(completed + 1, 1);
    document.getElementById('totalLevels').textContent = currentMaxLevel;
    document.getElementById('completedLevels').textContent = completed;
    document.getElementById('progressPercentage').textContent = percentage + '%';
}

// ... (rest of the code remains the same)
async function renderLevelsGrid(progress = []) {
    // Prevent duplicate rendering
    if (isRendering) {
        console.log('Already rendering, skipping...');
        return;
    }
    
    isRendering = true;
    console.log('renderLevelsGrid called with levels:', levels.length, 'levels');
    console.log('Levels data:', levels);
    
    const grid = document.getElementById('levelsGrid');
    grid.innerHTML = '';
    
    // Create a Set to track unique level IDs and prevent duplicates
    const processedLevels = new Set();
    
    for (let index = 0; index < levels.length; index++) {
        const level = levels[index];
        
        // Skip if we've already processed this level ID
        if (processedLevels.has(level.id)) {
            console.log('Skipping duplicate level ID:', level.id, level.name);
            continue;
        }
        
        processedLevels.add(level.id);
        console.log('Rendering level:', level.name, 'ID:', level.id, 'Order:', level.order_index);
        
        const levelProgress = progress.find(p => p.level_id === level.id);
        const status = levelProgress ? levelProgress.status : 'not_completed';
        const isUnlocked = await isLevelUnlocked(level.id);
        
        // Skip locked levels completely - don't render them at all
        if (!isUnlocked) {
            console.log('Skipping locked level:', level.name);
            continue;
        }
        
        const levelCard = document.createElement('div');
        levelCard.className = `glass-effect rounded-2xl p-6 card-hover slide-in level-card ${status === 'completed' ? 'completed' : ''} holographic`;
        levelCard.style.animationDelay = `${index * 0.15}s`;
        
        // Level icons based on order
        const levelIcons = ['fa-rocket', 'fa-brain', 'fa-code', 'fa-flask', 'fa-trophy'];
        const levelColors = ['text-blue-400', 'text-purple-400', 'text-pink-400', 'text-green-400', 'text-yellow-400'];
        const iconIndex = (level.order_index - 1) % levelIcons.length;
        
        const statusColors = {
            'completed': 'bg-green-500',
            'not_completed': 'bg-gray-600',
            'in_progress': 'bg-yellow-500'
        };
        
        const statusIcons = {
            'completed': 'fa-check-circle',
            'not_completed': 'fa-circle',
            'in_progress': 'fa-spinner fa-spin'
        };
        
        // Progress percentage for this level
        const progressPercent = status === 'completed' ? 100 : status === 'in_progress' ? 50 : 0;
        
        levelCard.innerHTML = `
            <div class="relative">
                <!-- Animated background particles -->
                <div class="absolute inset-0 overflow-hidden rounded-2xl">
                    ${Array.from({length: 3}, (_, i) => `
                        <div class="particle float-animation" style="left: ${20 + i * 30}%; top: ${10 + i * 20}%; animation-delay: ${i * 0.5}s;"></div>
                    `).join('')}
                </div>
                
                <!-- Level header -->
                <div class="flex items-start justify-between mb-6 relative z-10">
                    <div class="flex items-center space-x-4">
                        <div class="w-16 h-16 rounded-full ${statusColors[status]} bg-opacity-20 flex items-center justify-center glow-animation">
                            <i class="fas ${levelIcons[iconIndex]} ${levelColors[iconIndex]} text-2xl"></i>
                        </div>
                        <div>
                            <h3 class="text-xl font-bold text-white neon-text">${level.name}</h3>
                            <p class="text-white/70 text-sm flex items-center">
                                <i class="fas fa-layer-group mr-2 text-xs"></i>
                                Level ${level.order_index} of ${levels.length}
                            </p>
                        </div>
                    </div>
                    ${status === 'completed' ? 
                        '<div class="px-3 py-1 bg-green-500 bg-opacity-20 text-green-400 rounded-full text-sm font-medium shimmer border border-green-400/30"><i class="fas fa-check mr-1"></i>Completed</div>' : 
                        status === 'in_progress' ?
                        '<div class="px-3 py-1 bg-yellow-500 bg-opacity-20 text-yellow-400 rounded-full text-sm font-medium pulse-animation border border-yellow-400/30"><i class="fas fa-spinner fa-spin mr-1"></i>In Progress</div>' :
                        '<div class="px-3 py-1 bg-gray-600 bg-opacity-20 text-gray-400 rounded-full text-sm font-medium border border-gray-400/30"><i class="fas fa-clock mr-1"></i>Not Started</div>'
                    }
                </div>
                
                <!-- Level description -->
                <div class="mb-6 relative z-10">
                    <p class="text-white/80 leading-relaxed">${level.description}</p>
                </div>
                
                <!-- Progress ring -->
                <div class="mb-6 relative z-10">
                    <div class="flex items-center justify-center">
                        <div class="relative w-20 h-20">
                            <svg class="progress-ring w-20 h-20">
                                <circle cx="40" cy="40" r="36" stroke="rgba(255,255,255,0.1)" stroke-width="8" fill="none"/>
                                <circle cx="40" cy="40" r="36" stroke="${status === 'completed' ? '#10b981' : status === 'in_progress' ? '#eab308' : '#6b7280'}" 
                                        stroke-width="8" fill="none"
                                        stroke-dasharray="${2 * Math.PI * 36}"
                                        stroke-dashoffset="${2 * Math.PI * 36 * (1 - progressPercent / 100)}"
                                        stroke-linecap="round"
                                        class="transition-all duration-1000 ease-out"/>
                            </svg>
                            <div class="absolute inset-0 flex items-center justify-center">
                                <span class="text-white font-bold text-lg">${progressPercent}%</span>
                            </div>
                        </div>
                    </div>
                </div>
                
                <!-- Status options -->
                <div class="space-y-3 relative z-10">
                    <label class="flex items-center space-x-3 cursor-pointer group">
                        <input type="radio" name="level_${level.id}" value="not_completed" 
                               ${status === 'not_completed' ? 'checked' : ''}
                               onchange="updateProgress(${level.id}, 'not_completed')"
                               class="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500">
                        <span class="text-white/80 group-hover:text-white transition-colors">
                            <i class="fas fa-pause-circle mr-2"></i>Not Started
                        </span>
                    </label>
                    
                    <label class="flex items-center space-x-3 cursor-pointer group">
                        <input type="radio" name="level_${level.id}" value="in_progress" 
                               ${status === 'in_progress' ? 'checked' : ''}
                               onchange="updateProgress(${level.id}, 'in_progress')"
                               class="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500">
                        <span class="text-white/80 group-hover:text-white transition-colors">
                            <i class="fas fa-play-circle mr-2"></i>In Progress
                        </span>
                    </label>
                    
                    <label class="flex items-center space-x-3 cursor-pointer group">
                        <input type="radio" name="level_${level.id}" value="completed" 
                               ${status === 'completed' ? 'checked' : ''}
                               onchange="updateProgress(${level.id}, 'completed')"
                               class="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500">
                        <span class="text-white/80 group-hover:text-white transition-colors">
                            <i class="fas fa-check-circle mr-2"></i>Completed
                        </span>
                    </label>
                </div>
            </div>
        `;
        
        grid.appendChild(levelCard);
        console.log('Added level card for:', level.name);
    }
    
    console.log('Total cards rendered:', grid.children.length);
    
    // Add a futuristic message about locked levels if any are hidden
    const unlockedCount = await getUnlockedLevelsCount();
    if (unlockedCount < levels.length) {
        const lockedMessage = document.createElement('div');
        lockedMessage.className = 'glass-effect rounded-2xl p-8 text-center tech-grid slide-in';
        lockedMessage.style.animationDelay = `${unlockedCount * 0.15}s`;
        lockedMessage.innerHTML = `
            <div class="relative">
                <div class="text-6xl mb-4 float-animation">
                    <i class="fas fa-lock text-red-400 neon-text"></i>
                </div>
                <h3 class="text-2xl font-bold text-white mb-4 neon-text">Levels Locked</h3>
                <p class="text-white/70 mb-2">Complete current levels to unlock more challenges!</p>
                <p class="text-lg text-purple-400 font-semibold">
                    <i class="fas fa-key mr-2"></i>
                    ${levels.length - unlockedCount} levels remain locked
                </p>
                <div class="mt-6 flex justify-center space-x-2">
                    ${Array.from({length: levels.length - unlockedCount}, (_, i) => 
                        `<div class="w-2 h-2 bg-red-400 rounded-full opacity-50"></div>`
                    ).join('')}
                </div>
            </div>
        `;
        grid.appendChild(lockedMessage);
    }
    
    // Reset the rendering flag
    setTimeout(() => {
        isRendering = false;
    }, 100);
}

// Get count of unlocked levels
async function getUnlockedLevelsCount() {
    if (!currentUser || currentUser.role !== 'student') return levels.length;
    
    let unlockedCount = 0;
    for (const level of levels) {
        const isUnlocked = await isLevelUnlocked(level.id);
        if (isUnlocked) unlockedCount++;
    }
    return unlockedCount;
}

// Update progress
async function updateProgress(levelId, status) {
    if (!currentUser || currentUser.role !== 'student') return;
    
    try {
        const response = await fetch('/api/student/progress', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                studentId: currentUser.id,
                levelId: levelId,
                status: status
            })
        });
        
        if (response.ok) {
            showNotification('Progress updated successfully!', 'success');
            
            // If level was completed, show celebration
            if (status === 'completed') {
                celebrateLevelCompletion();
            }
            
            // Refresh all data
            loadStudentProgress();
        } else {
            showNotification('Failed to update progress', 'error');
        }
    } catch (error) {
        console.error('Error updating progress:', error);
        showNotification('Failed to update progress', 'error');
    }
}

// Celebrate level completion
function celebrateLevelCompletion() {
    const celebration = document.createElement('div');
    celebration.className = 'fixed inset-0 flex items-center justify-center z-50 pointer-events-none bg-black bg-opacity-50';
    celebration.innerHTML = `
        <div class="text-center slide-in bg-white bg-opacity-10 backdrop-filter backdrop-blur-lg rounded-2xl p-8 max-w-md">
            <div class="text-6xl mb-4"></div>
            <div class="text-4xl font-bold text-white mb-2"> Level Completed! </div>
            <div class="text-xl text-white/80 mb-4">Great job! You've unlocked the next level! </div>
            <div class="text-lg text-green-400">
                <i class="fas fa-unlock-alt mr-2"></i>
                New level is now available!
            </div>
        </div>
    `;
    
    document.body.appendChild(celebration);
    
    setTimeout(() => {
        celebration.remove();
    }, 3000);
}

// Load all students (admin)
async function loadStudents() {
    console.log('Loading students for admin dashboard...');
    
    if (!currentUser || currentUser.role !== 'admin') {
        console.log('Not admin or no current user, skipping loadStudents');
        return;
    }
    
    try {
        const response = await fetch(`/api/admin/students?page=${currentPage}&limit=${studentsPerPage}`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });
        
        console.log('Students API response status:', response.status);
        
        if (response.ok) {
            const data = await response.json();
            allStudents = data.students;
            pagination = data.pagination;
            
            console.log('Students loaded:', allStudents.length, 'on page', currentPage);
            console.log('Pagination:', pagination);
            
            renderStudentsTable();
            updatePaginationControls();
            updateSystemStatus();
        } else {
            console.error('Failed to load students, status:', response.status);
            showNotification('Failed to load students', 'error');
        }
    } catch (error) {
        console.error('Error loading students:', error);
        showNotification('Failed to load students', 'error');
    }
}

// Refresh students
function refreshStudents() {
    loadStudents();
}

// Render students table
function renderStudentsTable() {
    const tbody = document.getElementById('studentsTableBody');
    tbody.innerHTML = '';
    
    allStudents.forEach((student, index) => {
        const progress = student.progress_percentage || 0;
        const status = progress === 100 ? 'Completed' : progress > 0 ? 'In Progress' : 'Not Started';
        const statusColor = progress === 100 ? 'text-green-400' : progress > 0 ? 'text-yellow-400' : 'text-gray-400';
        
        // Get current level name
        const currentLevelName = student.current_level_order ? 
            `Level ${student.current_level_order}` : 'Level 1';
        
        const row = document.createElement('tr');
        row.className = 'border-b border-white/10 hover:bg-white/5 transition-colors slide-in';
        row.style.animationDelay = `${index * 0.05}s`;
        
        row.innerHTML = `
            <td class="py-4 px-4">
                <div class="flex items-center space-x-3">
                    <div class="w-10 h-10 rounded-full bg-purple-500 bg-opacity-20 flex items-center justify-center">
                        <i class="fas fa-user text-purple-400"></i>
                    </div>
                    <div>
                        <p class="font-medium text-white">${student.name}</p>
                        <p class="text-white/60 text-sm">ID: ${student.id}</p>
                    </div>
                </div>
            </td>
            <td class="py-4 px-4">
                <div class="flex items-center space-x-3">
                    <div class="w-24 bg-white/20 rounded-full h-2">
                        <div class="bg-gradient-to-r from-blue-400 to-purple-400 h-2 rounded-full transition-all duration-500" style="width: ${progress}%"></div>
                    </div>
                    <span class="text-white font-medium">${progress}%</span>
                </div>
            </td>
            <td class="py-4 px-4">
                <div class="flex flex-col">
                    <span class="text-white font-medium">${student.completed_levels}/${student.total_levels}</span>
                    <span class="text-white/60 text-sm">${currentLevelName}</span>
                </div>
            </td>
            <td class="py-4 px-4">
                <span class="px-3 py-1 rounded-full text-sm font-medium ${statusColor} bg-opacity-20 bg-current">
                    ${status}
                </span>
            </td>
            <td class="py-4 px-4">
                <div class="flex space-x-2">
                    <button onclick="viewStudentDetails(${student.id})" 
                            class="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors text-sm">
                        <i class="fas fa-eye mr-1"></i> View
                    </button>
                    <button onclick="resetStudentProgress(${student.id})" 
                            class="px-3 py-1 bg-red-500 text-white rounded hover:bg-red-600 transition-colors text-sm">
                        <i class="fas fa-redo mr-1"></i> Reset
                    </button>
                </div>
            </td>
        `;
        
        tbody.appendChild(row);
    });
}

// Update admin statistics
function updateAdminStats() {
    const totalStudents = allStudents.length;
    const completedAll = allStudents.filter(s => s.completed_levels === s.total_levels && s.total_levels > 0).length;
    const avgProgress = totalStudents > 0 
        ? Math.round(allStudents.reduce((sum, s) => sum + (s.total_levels > 0 ? (s.completed_levels / s.total_levels) * 100 : 0), 0) / totalStudents)
        : 0;
    
    document.getElementById('totalStudents').textContent = totalStudents;
    document.getElementById('activeStudents').textContent = Math.floor(totalStudents * 0.7); // Simulated active users
    document.getElementById('avgProgress').textContent = avgProgress + '%';
    document.getElementById('completedAll').textContent = completedAll;
}

// View student details
async function viewStudentDetails(studentId) {
    try {
        const response = await fetch(`/api/admin/student/${studentId}/progress`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });
        
        if (response.ok) {
            const progress = await response.json();
            const student = allStudents.find(s => s.id === studentId);
            
            renderStudentDetailModal(student, progress);
            document.getElementById('studentModal').classList.remove('hidden');
        } else {
            showNotification('Failed to load student details', 'error');
        }
    } catch (error) {
        console.error('Error loading student details:', error);
        showNotification('Failed to load student details', 'error');
    }
}

// Render student detail modal
function renderStudentDetailModal(student, progress) {
    const content = document.getElementById('studentDetailContent');
    
    const completedCount = progress.filter(p => p.status === 'completed').length;
    const progressPercentage = progress.length > 0 ? Math.round((completedCount / progress.length) * 100) : 0;
    
    content.innerHTML = `
        <div class="mb-6">
            <div class="flex items-center space-x-4 mb-4">
                <div class="w-16 h-16 rounded-full bg-purple-500 bg-opacity-20 flex items-center justify-center">
                    <i class="fas fa-user text-purple-400 text-2xl"></i>
                </div>
                <div>
                    <h4 class="text-xl font-bold text-white">${student.name}</h4>
                    <p class="text-white/60">Student ID: ${student.id}</p>
                </div>
            </div>
            
            <div class="grid grid-cols-3 gap-4 mb-6">
                <div class="bg-white/10 rounded-lg p-4">
                    <p class="text-white/60 text-sm">Total Levels</p>
                    <p class="text-2xl font-bold text-white">${progress.length}</p>
                </div>
                <div class="bg-white/10 rounded-lg p-4">
                    <p class="text-white/60 text-sm">Completed</p>
                    <p class="text-2xl font-bold text-green-400">${completedCount}</p>
                </div>
                <div class="bg-white/10 rounded-lg p-4">
                    <p class="text-white/60 text-sm">Progress</p>
                    <p class="text-2xl font-bold text-yellow-400">${progressPercentage}%</p>
                </div>
            </div>
        </div>
        
        <div class="space-y-4">
            <h5 class="text-lg font-semibold text-white mb-4">Level Progress Details</h5>
            ${progress.map((p, index) => {
                const statusColors = {
                    'completed': 'bg-green-500',
                    'not_completed': 'bg-gray-500',
                    'in_progress': 'bg-yellow-500'
                };
                
                return `
                    <div class="bg-white/10 rounded-lg p-4">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center space-x-3">
                                <div class="w-10 h-10 rounded-full ${statusColors[p.status]} bg-opacity-20 flex items-center justify-center">
                                    <i class="fas ${p.status === 'completed' ? 'fa-check' : p.status === 'in_progress' ? 'fa-spinner' : 'fa-circle'} text-${p.status === 'completed' ? 'green' : p.status === 'in_progress' ? 'yellow' : 'gray'}-400"></i>
                                </div>
                                <div>
                                    <p class="font-medium text-white">${p.name}</p>
                                    <p class="text-white/60 text-sm">${p.description}</p>
                                </div>
                            </div>
                            
                            <select onchange="updateStudentProgress(${student.id}, ${p.level_id}, this.value)" 
                                    class="px-3 py-1 rounded bg-white/20 text-white border border-white/30 focus:outline-none focus:ring-2 focus:ring-white/50">
                                <option value="not_completed" ${p.status === 'not_completed' ? 'selected' : ''}>Not Started</option>
                                <option value="in_progress" ${p.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
                                <option value="completed" ${p.status === 'completed' ? 'selected' : ''}>Completed</option>
                            </select>
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

// Update student progress (admin)
async function updateStudentProgress(studentId, levelId, status) {
    try {
        const response = await fetch('/api/admin/update-progress', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                studentId: studentId,
                levelId: levelId,
                status: status
            })
        });
        
        if (response.ok) {
            showNotification('Progress updated successfully!', 'success');
            viewStudentDetails(studentId); // Refresh the modal
            loadStudents(); // Refresh the main table
        } else {
            showNotification('Failed to update progress', 'error');
        }
    } catch (error) {
        console.error('Error updating student progress:', error);
        showNotification('Failed to update progress', 'error');
    }
}

// Reset student progress
async function resetStudentProgress(studentId) {
    if (!confirm('Are you sure you want to reset this student\'s progress? This action cannot be undone.')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/admin/reset-student/${studentId}`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });
        
        if (response.ok) {
            showNotification('Student progress reset successfully!', 'success');
            loadStudents(); // Refresh the table
        } else {
            showNotification('Failed to reset student progress', 'error');
        }
    } catch (error) {
        console.error('Error resetting student progress:', error);
        showNotification('Failed to reset student progress', 'error');
    }
}

// Close student modal
function closeStudentModal() {
    document.getElementById('studentModal').classList.add('hidden');
}

// Show notification
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `fixed top-4 right-4 px-6 py-3 rounded-lg shadow-lg z-50 slide-in ${
        type === 'success' ? 'bg-green-500' : 
        type === 'error' ? 'bg-red-500' : 
        'bg-blue-500'
    } text-white`;
    notification.innerHTML = `
        <div class="flex items-center space-x-3">
            <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>
            <span>${message}</span>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Check for existing session on page load
window.addEventListener('load', () => {
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');
    
    if (token && user) {
        currentUser = JSON.parse(user);
        
        if (currentUser.role === 'student') {
            showStudentDashboard();
        } else if (currentUser.role === 'admin') {
            showAdminDashboard();
        }
    }
});

// Handle browser back/forward
window.addEventListener('popstate', () => {
    if (currentUser) {
        if (currentUser.role === 'student') {
            showStudentDashboard();
        } else if (currentUser.role === 'admin') {
            showAdminDashboard();
        }
    } else {
        logout();
    }
});
