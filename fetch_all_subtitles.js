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
    if (!fs.existsSync(resolvedVideosPath)) {
        console.error(`Error: ${resolvedVideosPath} not found. Please create it first.`);
        console.log('Format: [{"url": "https://www.youtube.com/watch?v=...", "title": "Video Title"}]');
        process.exit(1);
    }
    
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
