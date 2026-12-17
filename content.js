    const PICKER_STYLES = `
.x-media-picker-overlay {
    position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
    background: rgba(0, 0, 0, 0.6); z-index: 9999;
    display: flex; align-items: center; justify-content: center;
    backdrop-filter: blur(2px);
}
.x-media-picker-modal {
    background: #000; border: 1px solid #333; border-radius: 16px;
    padding: 20px; width: 320px; max-width: 90%;
    box-shadow: 0 8px 30px rgba(255, 255, 255, 0.1);
    color: #fff; font-family: sans-serif;
}
.x-media-picker-header {
    font-size: 18px; font-weight: bold; margin-bottom: 15px;
    text-align: center; border-bottom: 1px solid #333; padding-bottom: 10px;
}
.x-media-grid {
    display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 20px;
}
.x-media-item {
    position: relative; cursor: pointer; border-radius: 8px; overflow: hidden;
    aspect-ratio: 1; border: 2px solid transparent; transition: all 0.2s;
}
.x-media-item.selected {
    border-color: #1d9bf0; opacity: 1;
}
.x-media-item:not(.selected) {
    opacity: 0.5; filter: grayscale(0.5);
}
.x-media-item img {
    width: 100%; height: 100%; object-fit: cover;
}
.x-media-number {
    position: absolute; top: 5px; left: 5px;
    background: rgba(0, 0, 0, 0.7); color: #fff;
    width: 20px; height: 20px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-size: 12px; font-weight: bold;
}
.x-picker-actions {
    display: flex; gap: 10px;
}
.x-btn {
    flex: 1; padding: 10px; border-radius: 20px; border: none;
    font-weight: bold; cursor: pointer; font-size: 14px;
    display: flex; align-items: center; justify-content: center;
}
.x-btn-primary { background: #1d9bf0; color: #fff; }
.x-btn-primary:hover { background: #1a8cd8; }
.x-btn-secondary { background: #eff3f4; color: #0f1419; }
.x-btn-secondary:hover { background: #d7dbdc; }
`;

const styleSheet = document.createElement("style");
styleSheet.innerText = PICKER_STYLES;
document.head.appendChild(styleSheet);

const DOWNLOAD_ICON_SVG = `
<svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-1plcrui r-lrvibr r-1xvli5t r-1hdv0qi">
    <g>
        <path d="M12 15.586l-4.293-4.293-1.414 1.414L12 18.414l5.707-5.707-1.414-1.414z"></path>
        <path d="M11 0.5h2v15.5h-2z"></path>
    </g>
</svg>
`;

function createMediaPicker(mediaItems) {
    const overlay = document.createElement('div');
    overlay.className = 'x-media-picker-overlay';

    const modal = document.createElement('div');
    modal.className = 'x-media-picker-modal';
    
    const header = document.createElement('div');
    header.className = 'x-media-picker-header';
    header.innerText = 'Select Media to Download';
    
    const grid = document.createElement('div');
    grid.className = 'x-media-grid';

    const selectedIndices = new Set(mediaItems.map((_, i) => i));

    mediaItems.forEach((item, index) => {
        const cell = document.createElement('div');
        cell.className = 'x-media-item selected';
        
        const img = document.createElement('img');
        img.src = item.thumbnail || item.url;
        
        const numBadge = document.createElement('div');
        numBadge.className = 'x-media-number';
        numBadge.innerText = index + 1;

        cell.appendChild(img);
        cell.appendChild(numBadge);

        cell.onclick = () => {
            if (selectedIndices.has(index)) {
                selectedIndices.delete(index);
                cell.classList.remove('selected');
            } else {
                selectedIndices.add(index);
                cell.classList.add('selected');
            }
        };

        grid.appendChild(cell);
    });

    const actions = document.createElement('div');
    actions.className = 'x-picker-actions';

    const btnCancel = document.createElement('button');
    btnCancel.className = 'x-btn x-btn-secondary';
    btnCancel.innerText = 'Cancel';
    btnCancel.onclick = () => document.body.removeChild(overlay);

    const btnDownload = document.createElement('button');
    btnDownload.className = 'x-btn x-btn-primary';
    btnDownload.innerText = 'Download';
    btnDownload.onclick = async () => {
        const selected = Array.from(selectedIndices).sort((a, b) => a - b).map(i => mediaItems[i]);
        if (selected.length === 0) {
            document.body.removeChild(overlay);
            return;
        }
        btnDownload.disabled = true;
        btnCancel.disabled = true;
        try {
            await processAndDownload(selected, (p) => {
                btnDownload.innerText = Math.round(p * 100) + '%';
            });
        } finally {
            if (overlay.parentElement) document.body.removeChild(overlay);
        }
    };

    actions.appendChild(btnCancel);
    actions.appendChild(btnDownload);

    modal.appendChild(header);
    modal.appendChild(grid);
    modal.appendChild(actions);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
}

function hasMedia(tweet) {
    const photo = tweet.querySelector('[data-testid="tweetPhoto"]');
    const video = tweet.querySelector('[data-testid="videoPlayer"]');
    const rawVideo = tweet.querySelector('video');
    return photo || video || rawVideo;
}

function handleDownload(tweetElement, btnEl) {
    const uniqueId = Date.now().toString() + Math.random().toString().slice(2);
    tweetElement.setAttribute('data-x-downloader-target', uniqueId);

    let fallbackTimeout;

    const responseHandler = (event) => {
        if (event.source !== window || 
            event.origin !== window.location.origin ||
            event.data.type !== 'X_DOWNLOAD_RESPONSE' || 
            event.data.targetId !== uniqueId) {
            return;
        }

        clearTimeout(fallbackTimeout);
        window.removeEventListener('message', responseHandler);
        tweetElement.removeAttribute('data-x-downloader-target');

        const mediaItems = event.data.media;

        if (!mediaItems || mediaItems.length === 0) {
            alert("No media found (or media is protected).");
            return;
        }

        if (mediaItems.length === 1) {
            runButtonDownload(mediaItems, btnEl);
        } else {
            createMediaPicker(mediaItems);
        }
    };

    window.addEventListener('message', responseHandler);
    
    fallbackTimeout = setTimeout(() => {
        window.removeEventListener('message', responseHandler);
        tweetElement.removeAttribute('data-x-downloader-target');
    }, 5000);

    window.postMessage({
        type: 'X_DOWNLOAD_REQUEST',
        targetId: uniqueId
    }, window.location.origin);
}

function addDownloadButton(tweet) {
    if (!hasMedia(tweet)) return;

    const replyBtn = tweet.querySelector('[data-testid="reply"]');
    if (!replyBtn) return;

    const actionBar = replyBtn.closest('div[role="group"]');
    if (!actionBar) return;

    let buttonContainer = actionBar.querySelector('.x-media-downloader-btn');

    if (!buttonContainer) {
        buttonContainer = document.createElement('div');
        buttonContainer.className = 'css-1dbjc4n r-18u37iz r-1h0z5md x-media-downloader-btn';
        buttonContainer.style.display = 'flex';
        buttonContainer.style.alignItems = 'center';
        
        buttonContainer.style.marginLeft = 'auto'; 
        buttonContainer.style.marginRight = '7px';

        const innerDiv = document.createElement('div');
        innerDiv.className = 'css-1dbjc4n r-1777fci r-bt1l66 r-bztko3 r-lrvibr r-1xvli5t r-1hdv0qi';
        innerDiv.style.height = '35px';
        innerDiv.style.width = '35px';
        innerDiv.style.borderRadius = '9999px';
        innerDiv.style.display = 'flex';
        innerDiv.style.alignItems = 'center';
        innerDiv.style.justifyContent = 'center';
        innerDiv.style.transition = 'background-color 0.2s';
        innerDiv.style.cursor = 'pointer'; 
        innerDiv.style.margin = '-8px';

        innerDiv.onmouseover = () => innerDiv.style.backgroundColor = 'rgba(29, 155, 240, 0.1)';
        innerDiv.onmouseout = () => innerDiv.style.backgroundColor = 'transparent';

        innerDiv.innerHTML = DOWNLOAD_ICON_SVG;
        
        const svg = innerDiv.querySelector('svg');
        svg.style.height = '1.25rem';
        svg.style.fill = 'rgb(113, 118, 123)';

        innerDiv.addEventListener('click', (e) => {
            e.stopPropagation();
            handleDownload(tweet, innerDiv);
        });

        buttonContainer.appendChild(innerDiv);
    }

    const getAnchorContainer = (targetBtn) => {
        let current = targetBtn;
        while (current && current.parentElement !== actionBar) {
            current = current.parentElement;
        }
        return current;
    };

    const bookmarkBtn = actionBar.querySelector('[data-testid="bookmark"]') || 
                        actionBar.querySelector('[data-testid="removeBookmark"]');
    
    const shareBtn = actionBar.querySelector('[data-testid="share"]') || 
                     actionBar.querySelector('[aria-label="Share post"]') || 
                     actionBar.querySelector('[aria-label="Share"]');

    const timeEls = tweet.querySelectorAll('time');
    const isDetailedView = Array.from(timeEls).some(t => t.textContent.includes('·'));

    if (isDetailedView) {
        if (shareBtn) {
            const anchor = getAnchorContainer(shareBtn);
            if (anchor) {
                actionBar.insertBefore(buttonContainer, anchor);
                return;
            }
        }
    }

    if (bookmarkBtn) {
        const anchor = getAnchorContainer(bookmarkBtn);
        if (anchor) {
            actionBar.insertBefore(buttonContainer, anchor);
            return;
        }
    }

    if (shareBtn) {
        const anchor = getAnchorContainer(shareBtn);
        if (anchor) actionBar.insertBefore(buttonContainer, anchor);
    } else {
        if (buttonContainer.parentElement !== actionBar) {
            actionBar.appendChild(buttonContainer);
        }
    }
}

const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
            if (node.nodeType === 1) {
                const tweets = node.querySelectorAll ? node.querySelectorAll('[data-testid="tweet"]') : [];
                tweets.forEach(addDownloadButton);
                
                if (node.getAttribute && node.getAttribute('data-testid') === 'tweet') {
                    addDownloadButton(node);
                }

                if (node.querySelector('[data-testid="tweetPhoto"], [data-testid="videoPlayer"]') ||
                    node.getAttribute('data-testid') === 'tweetPhoto' || 
                    node.getAttribute('data-testid') === 'videoPlayer') {
                    
                    const parentTweet = node.closest('[data-testid="tweet"]');
                    if (parentTweet) addDownloadButton(parentTweet);
                }

                if (node.querySelector('[data-testid="reply"], [data-testid="share"], [data-testid="bookmark"]') ||
                    node.getAttribute('data-testid') === 'reply' ||
                    node.getAttribute('data-testid') === 'share') {
                    
                    const parentTweet = node.closest('[data-testid="tweet"]');
                    if (parentTweet) addDownloadButton(parentTweet);
                }
            }
        }
    }
});

observer.observe(document.body, { childList: true, subtree: true });
document.querySelectorAll('[data-testid="tweet"]').forEach(addDownloadButton);

const getConvertSetting = () => new Promise(res => {
    chrome.storage.local.get(['convertGifs'], r => res(r.convertGifs !== false));
});

const blobToDataUrl = (blob) => new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = () => rej(new Error('read failed'));
    fr.readAsDataURL(blob);
});

const fetchVideoBlob = async (url) => {
    try {
        const r = await fetch(url);
        if (!r.ok) throw new Error('http ' + r.status);
        return await r.blob();
    } catch (e) {
        const resp = await chrome.runtime.sendMessage({ action: 'fetch_video', url });
        if (!resp || !resp.dataUrl) throw new Error('fetch failed');
        return await (await fetch(resp.dataUrl)).blob();
    }
};

async function processAndDownload(mediaItems, onProgress) {
    const convert = await getConvertSetting();
    const gifCount = convert ? mediaItems.filter(m => m.type === 'gif').length : 0;
    const urls = [];
    let done = 0;
    for (const item of mediaItems) {
        if (convert && item.type === 'gif') {
            try {
                urls.push(await convertGifItem(item.url, p => onProgress((done + p) / gifCount)));
            } catch (e) {
                console.warn('X Downloader: GIF conversion failed, falling back to mp4', e);
                urls.push(item.url);
            }
            done++;
        } else {
            urls.push(item.url);
        }
    }
    chrome.runtime.sendMessage({ action: 'download_media', urls: urls });
}

async function runButtonDownload(mediaItems, btnEl) {
    const orig = btnEl ? btnEl.innerHTML : null;
    try {
        await processAndDownload(mediaItems, (p) => {
            if (btnEl) {
                btnEl.style.fontSize = '10px';
                btnEl.style.color = 'rgb(113, 118, 123)';
                btnEl.textContent = Math.round(p * 100) + '%';
            }
        });
    } finally {
        if (btnEl && orig !== null) {
            btnEl.innerHTML = orig;
            btnEl.style.fontSize = '';
            btnEl.style.color = '';
        }
    }
}

async function convertGifItem(url, onProgress) {
    const blob = await fetchVideoBlob(url);
    const objUrl = URL.createObjectURL(blob);
    try {
        const captured = await captureFrames(objUrl, p => onProgress(p * 0.5));
        const gifBlob = await encodeGif(captured, p => onProgress(0.5 + p * 0.5));
        return await blobToDataUrl(gifBlob);
    } finally {
        URL.revokeObjectURL(objUrl);
    }
}

const captureFrames = (src, onProgress) => new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.src = src;
    v.addEventListener('error', () => reject(new Error('video load failed')));
    v.addEventListener('loadedmetadata', async () => {
        try {
            const scale = Math.min(1, 480 / v.videoWidth);
            const w = Math.round(v.videoWidth * scale);
            const h = Math.round(v.videoHeight * scale);
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            const fps = 10;
            const dur = v.duration;
            const frames = [];
            for (let t = 0; t < dur && frames.length < 300; t += 1 / fps) {
                await new Promise((res) => {
                    const onSeek = () => { v.removeEventListener('seeked', onSeek); res(); };
                    v.addEventListener('seeked', onSeek);
                    v.currentTime = Math.max(0.001, Math.min(t, dur - 0.01));
                });
                ctx.drawImage(v, 0, 0, w, h);
                frames.push(ctx.getImageData(0, 0, w, h).data);
                onProgress(Math.min(1, t / dur));
            }
            resolve({ frames: frames, w: w, h: h, delay: Math.round(100 / fps) });
        } catch (err) {
            reject(err);
        }
    });
});

const encodeGif = async ({ frames, w, h, delay }, onProgress) => {
    const stride = Math.max(1, Math.floor((frames.length * w * h) / 65536)) * 4;
    const samples = [];
    frames.forEach(data => {
        for (let i = 0; i < data.length; i += stride) samples.push([data[i], data[i + 1], data[i + 2]]);
    });
    let boxes = [samples];
    while (boxes.length < 256) {
        let bi = -1, bch = 0, br = 0;
        for (let i = 0; i < boxes.length; i++) {
            const box = boxes[i];
            if (box.length < 2) continue;
            for (let ch = 0; ch < 3; ch++) {
                let mn = 255, mx = 0;
                for (let j = 0; j < box.length; j++) {
                    const val = box[j][ch];
                    if (val < mn) mn = val;
                    if (val > mx) mx = val;
                }
                if (mx - mn > br) { br = mx - mn; bi = i; bch = ch; }
            }
        }
        if (bi < 0) break;
        const box = boxes[bi];
        box.sort((a, b) => a[bch] - b[bch]);
        const mid = box.length >> 1;
        boxes.splice(bi, 1, box.slice(0, mid), box.slice(mid));
    }
    const palette = boxes.map(box => {
        let r = 0, g = 0, b = 0;
        for (const p of box) { r += p[0]; g += p[1]; b += p[2]; }
        const n = box.length || 1;
        return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    });
    const cache = new Map();
    const nearest = (r, g, b) => {
        const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
        let idx = cache.get(key);
        if (idx === undefined) {
            let bd = Infinity;
            idx = 0;
            for (let i = 0; i < palette.length; i++) {
                const p = palette[i];
                const d = (r - p[0]) * (r - p[0]) + (g - p[1]) * (g - p[1]) + (b - p[2]) * (b - p[2]);
                if (d < bd) { bd = d; idx = i; }
            }
            cache.set(key, idx);
        }
        return idx;
    };
    const lzw = (indices) => {
        const out = [];
        let buf = 0, bits = 0;
        const emit = (code, size) => {
            buf |= code << bits;
            bits += size;
            while (bits >= 8) { out.push(buf & 255); buf >>= 8; bits -= 8; }
        };
        const EOI = 257;
        let table = new Map(), next = EOI + 1, size = 9;
        emit(256, size);
        let cur = indices[0];
        for (let i = 1; i < indices.length; i++) {
            const k = indices[i];
            const found = table.get((cur << 8) | k);
            if (found !== undefined) { cur = found; continue; }
            emit(cur, size);
            if (next === 4096) {
                emit(256, size);
                table = new Map();
                next = EOI + 1;
                size = 9;
            } else {
                if (next >= (1 << size)) size++;
                table.set((cur << 8) | k, next++);
            }
            cur = k;
        }
        emit(cur, size);
        emit(EOI, size);
        if (bits > 0) out.push(buf & 255);
        return out;
    };
    const bytes = [];
    const w16 = (val) => bytes.push(val & 255, (val >> 8) & 255);
    bytes.push(71, 73, 70, 56, 57, 97);
    w16(w); w16(h);
    bytes.push(0xF7, 0, 0);
    for (let i = 0; i < 256; i++) {
        const p = palette[i] || [0, 0, 0];
        bytes.push(p[0], p[1], p[2]);
    }
    bytes.push(0x21, 0xFF, 0x0B, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, 0, 0, 0);
    for (let f = 0; f < frames.length; f++) {
        const data = frames[f];
        const indices = new Uint8Array(w * h);
        for (let p = 0, i = 0; p < data.length; p += 4, i++) {
            indices[i] = nearest(data[p], data[p + 1], data[p + 2]);
        }
        bytes.push(0x21, 0xF9, 4, 4, delay & 255, (delay >> 8) & 255, 0, 0);
        bytes.push(0x2C);
        w16(0); w16(0); w16(w); w16(h);
        bytes.push(0, 8);
        const comp = lzw(indices);
        for (let i = 0; i < comp.length; i += 255) {
            const chunk = comp.slice(i, i + 255);
            bytes.push(chunk.length, ...chunk);
        }
        bytes.push(0);
        onProgress((f + 1) / frames.length);
        await new Promise(r => setTimeout(r, 0));
    }
    bytes.push(0x3B);
    return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
};