document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const maghribInput = document.getElementById('maghrib-time');
    const fajrInput = document.getElementById('fajr-time');
    const currentTimeInput = document.getElementById('current-time');
    
    const nightDurationEl = document.getElementById('night-duration');
    const midnightEl = document.getElementById('islamic-midnight');
    const tahajjudStartEl = document.getElementById('tahajjud-start');
    const fajrEndEl = document.getElementById('fajr-end');
    
    const statusBadge = document.getElementById('time-status-badge');
    const statusText = document.getElementById('time-status-text');
    
    const useLocationBtn = document.getElementById('use-location-btn');
    const apiStatusDot = document.getElementById('api-status-dot');
    const apiStatusText = document.getElementById('api-status-text');
    const btnSpinner = useLocationBtn.querySelector('.spinner');
    
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    let currentMode = 'boundaries'; // 'boundaries' or 'checker'

    // Set default values (Maghrib 18:00, Fajr 05:00)
    if (maghribInput && !maghribInput.value) maghribInput.value = "18:00";
    if (fajrInput && !fajrInput.value) fajrInput.value = "05:00";
    
    const now = new Date();
    const currentHours = now.getHours().toString().padStart(2, '0');
    const currentMinutes = now.getMinutes().toString().padStart(2, '0');
    if (currentTimeInput && !currentTimeInput.value) currentTimeInput.value = `${currentHours}:${currentMinutes}`;

    // Helper functions for time math
    function timeToMinutes(timeStr) {
        if (!timeStr) return 0;
        const [hours, minutes] = timeStr.split(':').map(Number);
        return (hours * 60) + minutes;
    }

    function minutesToTime(minutes) {
        // Handle next day wrap around
        minutes = Math.round(minutes) % (24 * 60);
        if (minutes < 0) minutes += 24 * 60;
        
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        
        // 12-hour format with AM/PM
        const period = hours >= 12 ? 'PM' : 'AM';
        const displayHours = hours % 12 === 0 ? 12 : hours % 12;
        const displayMins = mins.toString().padStart(2, '0');
        
        return `${displayHours}:${displayMins} ${period}`;
    }

    function formatDuration(minutes) {
        const hours = Math.floor(minutes / 60);
        const mins = Math.round(minutes % 60);
        return `${hours}h ${mins}m`;
    }

    // Core Calculation Logic
    function calculateNightTimes() {
        if (!maghribInput || !fajrInput) return;

        const maghribMins = timeToMinutes(maghribInput.value);
        let fajrMins = timeToMinutes(fajrInput.value);

        // If Fajr is "earlier" than Maghrib numerically, it means it's on the next day
        if (fajrMins <= maghribMins) {
            fajrMins += 24 * 60;
        }

        // 1. Total Night Duration
        const totalNightDuration = fajrMins - maghribMins;
        
        // 2. One Night-Third
        const oneThird = totalNightDuration / 3;
        
        // 3. Islamic Midnight (Nifs al-Layl)
        const islamicMidnight = maghribMins + (totalNightDuration / 2);
        
        // 4. Last Third Start Time (Tahajjud Peak Window)
        const lastThirdStart = fajrMins - oneThird;

        // Update DOM for Mode 1
        if (nightDurationEl) nightDurationEl.textContent = formatDuration(totalNightDuration);
        if (midnightEl) midnightEl.textContent = minutesToTime(islamicMidnight);
        if (tahajjudStartEl) tahajjudStartEl.textContent = minutesToTime(lastThirdStart);
        if (fajrEndEl) fajrEndEl.textContent = minutesToTime(fajrMins);

        // Mode 2: Check current time
        if (currentMode === 'checker' && currentTimeInput) {
            checkCurrentTime(maghribMins, totalNightDuration, oneThird);
        }
    }

    function checkCurrentTime(maghribMins, totalNightDuration, oneThird) {
        let checkMins = timeToMinutes(currentTimeInput.value);
        
        // Calculate relative to Maghrib (Maghrib = 0)
        let relativeMins = checkMins - maghribMins;
        if (relativeMins < 0) {
            relativeMins += 24 * 60; // Next day
        }

        // Check if outside night bounds
        if (relativeMins > totalNightDuration) {
            statusBadge.className = 'status-badge status-waiting';
            statusBadge.textContent = 'Daytime';
            statusText.textContent = 'It is currently daytime. Tahajjud is performed during the night.';
            return;
        }

        // Determine which third
        const third = Math.floor(relativeMins / oneThird) + 1;
        
        if (third === 3) {
            statusBadge.className = 'status-badge status-tahajjud';
            statusBadge.textContent = 'Tahajjud Time!';
            statusText.textContent = 'It is the last third of the night. This is the most virtuous time for Tahajjud prayer.';
        } else if (third === 2) {
            statusBadge.className = 'status-badge status-waiting';
            statusBadge.textContent = 'Second Third';
            statusText.textContent = 'It is the middle of the night. Tahajjud can be prayed now, but the last third is better.';
        } else {
            statusBadge.className = 'status-badge status-waiting';
            statusBadge.textContent = 'First Third';
            statusText.textContent = 'It is the first third of the night. It is better to sleep and wake up later for Tahajjud.';
        }
    }

    // Geolocation and Aladhan API
    async function fetchPrayerTimes() {
        if (!navigator.geolocation) {
            alert('Geolocation is not supported by your browser. Using manual fallback.');
            setApiStatus(false, 'Geolocation unavailable');
            return;
        }

        btnSpinner.classList.add('active');

        navigator.geolocation.getCurrentPosition(async (position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            
            // Get today's date format DD-MM-YYYY
            const today = new Date();
            const dd = String(today.getDate()).padStart(2, '0');
            const mm = String(today.getMonth() + 1).padStart(2, '0');
            const yyyy = today.getFullYear();
            const dateStr = `${dd}-${mm}-${yyyy}`;

            try {
                const response = await fetch(`https://api.aladhan.com/v1/timings/${dateStr}?latitude=${lat}&longitude=${lng}&method=2`);
                if (!response.ok) throw new Error('Network response was not ok');
                
                const data = await response.json();
                
                // API returns time in HH:mm format
                const maghrib = data.data.timings.Maghrib;
                const fajr = data.data.timings.Fajr;
                
                maghribInput.value = maghrib;
                fajrInput.value = fajr;
                
                setApiStatus(true, 'Live API sync active');
                calculateNightTimes();
                
            } catch (error) {
                console.error("API Fetch Error:", error);
                setApiStatus(false, 'API offline (Vanilla mode active)');
            } finally {
                btnSpinner.classList.remove('active');
            }
        }, (error) => {
            console.error("Geolocation Error:", error);
            setApiStatus(false, 'Location access denied');
            btnSpinner.classList.remove('active');
        });
    }

    function setApiStatus(isOnline, text) {
        if (isOnline) {
            apiStatusDot.className = 'status-dot online';
        } else {
            apiStatusDot.className = 'status-dot offline';
        }
        apiStatusText.textContent = text;
    }

    // Event Listeners
    if (maghribInput) maghribInput.addEventListener('input', calculateNightTimes);
    if (fajrInput) fajrInput.addEventListener('input', calculateNightTimes);
    if (currentTimeInput) currentTimeInput.addEventListener('input', calculateNightTimes);
    
    if (useLocationBtn) useLocationBtn.addEventListener('click', fetchPrayerTimes);

    // Tab Switching Logic
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active class from all
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            // Add active class to clicked
            btn.classList.add('active');
            const targetId = btn.getAttribute('data-target');
            document.getElementById(targetId).classList.add('active');
            
            currentMode = targetId === 'mode-1' ? 'boundaries' : 'checker';
            calculateNightTimes();
        });
    });

    // Initial Calculation
    calculateNightTimes();
});
