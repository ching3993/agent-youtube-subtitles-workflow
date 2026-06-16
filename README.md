# YouTube Subtitle Scraper & Multi-Agent Workflow Blueprint

This repository contains a complete, automated workflow for AI Agents to discover YouTube videos on specific topics, resolve redirection links, download subtitles, format them as structured Markdown documents, and execute a dual-agent coordination pattern to minimize token consumption.

---

## 🎯 Workflow Overview

```mermaid
graph TD
    A[Discover YouTube Videos] --> B[Resolve Redirection Links]
    B --> C[Bulk Download Subtitles]
    C --> D[Format Markdown Files & Generate Summary]
    D --> E[Multi-Agent Coordination & Context Control]
```

---

## 🛠️ Step-by-Step Implementation Guide

### Step 1: Video Discovery & URL Resolution
When searching via grounding search tools, search results often return wrapped redirection URLs (e.g., Google Grounding API redirects). Other Agents must resolve these to direct `youtube.com/watch` links.

Save the following code as `resolve_links.js` to resolve redirect links:

```javascript
const https = require('https');
const fs = require('fs');

async function resolveUrl(url) {
    return new Promise((resolve) => {
        const options = {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)'
            }
        };
        https.get(url, options, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                resolve(res.headers.location);
            } else {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    const match = data.match(/window\.location\.replace\("([^"]+)"\)/) || 
                                  data.match(/url=([^"]+)"/);
                    if (match && match[1]) {
                        resolve(match[1].replace(/\\u0026/g, '&'));
                    } else {
                        resolve(url);
                    }
                });
            }
        }).on('error', () => resolve(url));
    });
}
```

---

### Step 2: Subtitle Bulk Downloader
To download subtitles for a list of resolved YouTube URLs:
1. Initialize a Node.js project: `npm init -y`
2. Install `youtube-transcript`: `npm install youtube-transcript`
3. Execute the downloader script `fetch_all_subtitles.js`:

```javascript
const { YoutubeTranscript } = require('youtube-transcript');
const fs = require('fs');
const path = require('path');

const resolvedVideosPath = './resolved_videos.json';
const outputDir = './subtitles';

if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}

function sanitizeFilename(filename) {
    return filename.replace(/[\\/:*?"<>|]/g, "_").trim();
}

function formatTimestamp(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (num) => String(num).padStart(2, '0');
    return hours > 0 ? `[${pad(hours)}:${pad(minutes)}:${pad(seconds)}]` : `[${pad(minutes)}:${pad(seconds)}]`;
}

async function main() {
    const videos = JSON.parse(fs.readFileSync(resolvedVideosPath, 'utf8'));
    console.log(`Starting download for ${videos.length} videos...`);
    const successList = [];
    const failureList = [];

    for (let i = 0; i < videos.length; i++) {
        const video = videos[i];
        const videoIdMatch = video.url.match(/v=([^&]+)/);
        if (!videoIdMatch) continue;
        
        const videoId = videoIdMatch[1];
        const title = video.title || `Video_${videoId}`;
        
        try {
            const transcript = await YoutubeTranscript.fetchTranscript(videoId);
            let mdContent = `# ${title}\n\n- **URL**: ${video.url}\n- **ID**: \`${videoId}\`\n\n---\n\n## 📝 Paragraph Text\n\n`;
            
            let paragraphText = "";
            let wordCount = 0;
            for (const item of transcript) {
                let text = item.text.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
                paragraphText += text + " ";
                wordCount += text.length;
                if (wordCount > 300) {
                    paragraphText += "\n\n";
                    wordCount = 0;
                }
            }
            mdContent += paragraphText.trim() + "\n\n---\n\n## ⏱️ Timestamped Transcript\n\n";
            
            for (const item of transcript) {
                let text = item.text.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
                mdContent += `- \`${formatTimestamp(item.offset)}\` ${text}\n`;
            }
            
            const fileName = `${sanitizeFilename(title)}.md`;
            fs.writeFileSync(path.join(outputDir, fileName), mdContent, 'utf8');
            successList.push({ title, url: video.url, file: fileName });
            console.log(`Saved: ${fileName}`);
        } catch (err) {
            failureList.push({ title, url: video.url, reason: err.message });
            console.error(`Failed: ${title} - ${err.message}`);
        }
        
        if (i < videos.length - 1) await new Promise(r => setTimeout(r, 1500));
    }
    
    // Write summary README.md
    let summary = `# Download Summary\n\n- **Success**: ${successList.length}\n- **Failed**: ${failureList.length}\n\n## 🟢 Success\n`;
    for (const item of successList) {
        summary += `- [${item.title}](./subtitles/${encodeURIComponent(item.file)})\n`;
    }
    summary += `\n## 🔴 Failed\n`;
    for (const item of failureList) {
        summary += `- **${item.title}** - *Reason: ${item.reason}*\n`;
    }
    fs.writeFileSync(path.join(outputDir, 'README.md'), summary, 'utf8');
}

main();
```

---

## 🤖 Multi-Agent Orchestration & Token Optimization

To perform large-scale code generation or knowledge extraction without exhausting the Context Window of expensive models (like Claude 3.5 Sonnet):

### 1. The Dual-Agent Pattern (大腦與士兵分工)
* **Master Agent (大腦)**: Use a highly intelligent, desktop GUI-based agent (e.g., Claude Code) to handle **architecting, planning, and task breakdown**.
* **Worker Agent (士兵)**: Use a cheaper, headless CLI-based agent (e.g., OpenCode CLI running DeepSeek V4 Flash) to perform **bulk file reading, writing, and code implementation**.

### 2. Context Control Strategy (無頭派工與上下文縮小)
* **Problem**: Passing the entire execution log and file context back to the Master Agent wastes expensive tokens.
* **Solution**:
  1. The Master Agent writes instructions to a planning file (e.g., `plan.md`).
  2. The Master Agent issues a command line call to the Worker Agent to execute the plan.
  3. The Worker Agent runs the task, reads/writes local files, and writes its final results to a summary file (e.g., `result.md`).
  4. The Master Agent only reads the `result.md` summary file, keeping its own context window clean and small.

---

## 🚀 How to Execute this Workflow

To run this workflow, instruct your AI coding assistant:
1. "Create a file `resolved_videos.json` containing the list of target YouTube URLs and titles."
2. "Run the subtitle downloader script `fetch_all_subtitles.js` to download and structure the subtitles."
3. "Organize the output into a `subtitles` directory and read the `subtitles/README.md` to verify the download report."
4. "Consult `subtitles/` markdown files for targeted knowledge search."
