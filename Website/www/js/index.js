
const SERVER_ADDRESS = 'minecraft.samuelm.us.to';
let toastTimeout = null;

/**
 * Copies the server IP address to the user's clipboard using execCommand
 * fallback for maximum compatibility in embedded/sandboxed iframes,
 * and triggers visual button + toast feedback.
 */
function copyServerIP() {
    const tempInput = document.createElement('textarea');
    tempInput.value = SERVER_ADDRESS;
    tempInput.setAttribute('readonly', '');
    tempInput.style.position = 'fixed';
    tempInput.style.opacity = '0';
    document.body.appendChild(tempInput);
    tempInput.select();
    tempInput.setSelectionRange(0, 99999);

    let success = false;
    try {
        success = document.execCommand('copy');
    } catch (err) {
        success = false;
    }
    document.body.removeChild(tempInput);

    // Fallback to navigator.clipboard if execCommand was blocked
    if (!success && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(SERVER_ADDRESS).catch(() => { });
    }

    triggerCopyFeedback();
}

/**
 * Updates the Hero Copy Button state and displays a sleek toast notification.
 */
function triggerCopyFeedback() {
    const btn = document.getElementById('copy-ip-btn');
    const label = document.getElementById('copy-btn-label');
    const copyIcon = document.getElementById('copy-icon');
    const checkIcon = document.getElementById('check-icon');
    const toast = document.getElementById('toast');

    // Update primary button visual state
    if (btn && label && copyIcon && checkIcon) {
        label.textContent = 'Copied! ✓';
        copyIcon.classList.add('hidden');
        checkIcon.classList.remove('hidden');
        btn.classList.remove('bg-emerald-500', 'hover:bg-emerald-400');
        btn.classList.add('bg-teal-300', 'text-slate-950');

        clearTimeout(btn._resetTimer);
        btn._resetTimer = setTimeout(() => {
            label.textContent = 'Copy IP';
            copyIcon.classList.remove('hidden');
            checkIcon.classList.add('hidden');
            btn.classList.remove('bg-teal-300');
            btn.classList.add('bg-emerald-500', 'hover:bg-emerald-400');
        }, 2400);
    }

    // Show floating toast notification
    if (toast) {
        toast.classList.remove('opacity-0', 'translate-y-4');
        toast.classList.add('opacity-100', 'translate-y-0');

        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toast.classList.remove('opacity-100', 'translate-y-0');
            toast.classList.add('opacity-0', 'translate-y-4');
        }, 2800);
    }
}

/**
 * Expands or collapses extra troubleshooting tips.
 */
function toggleTroubleshoot() {
    const extra = document.getElementById('troubleshoot-extra');
    const arrow = document.getElementById('troubleshoot-arrow');
    if (!extra || !arrow) return;

    const isHidden = extra.classList.contains('hidden');
    if (isHidden) {
        extra.classList.remove('hidden');
        arrow.style.transform = 'rotate(180deg)';
    } else {
        extra.classList.add('hidden');
        arrow.style.transform = 'rotate(0deg)';
    }
}

/**
 * Subtle mouse parallax on desktop for the layered Minecraft mountain background.
 */
window.addEventListener('DOMContentLoaded', () => {
    const parallaxLayers = document.querySelectorAll('[data-parallax]');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const statusPill = document.getElementById('server-status');
    const statusLabel = document.getElementById('server-status-label');

    if (!prefersReducedMotion && parallaxLayers.length > 0) {
        window.addEventListener('mousemove', (e) => {
            const centerX = window.innerWidth / 2;
            const centerY = window.innerHeight / 2;
            const deltaX = e.clientX - centerX;
            const deltaY = e.clientY - centerY;

            parallaxLayers.forEach((layer) => {
                const speed = parseFloat(layer.getAttribute('data-parallax')) || 0;
                const x = -(deltaX * speed);
                const y = -(deltaY * speed * 0.5);
                layer.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
            });
        }, { passive: true });
    }

    if (statusPill && statusLabel) {
        const refreshServerStatus = async () => {
            try {
                const response = await fetch('/api/server-status', { cache: 'no-store' });
                if (!response.ok) throw new Error(`Status request failed: ${response.status}`);
                const status = await response.json();
                if (typeof status.online !== 'boolean') throw new Error('Invalid server status response');

                statusPill.dataset.state = status.online ? 'online' : 'offline';
                statusLabel.textContent = status.online
                    ? 'Server Online • Ready to Join'
                    : 'Server Offline • Not Ready to Join';
            } catch (error) {
                statusPill.dataset.state = 'unavailable';
                statusLabel.textContent = 'Status unavailable • Retry shortly';
            }
        };

        refreshServerStatus();
        window.setInterval(refreshServerStatus, 30000);
    }
});