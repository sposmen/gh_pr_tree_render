import React, { useState } from 'react';
import Dropdown from 'react-bootstrap/Dropdown';
import { useLanguage } from '../../Language';
import { useReactFlow } from '@xyflow/react';
import { dependencyPath } from './helpers/dependencyPath.mjs';
import { Download } from 'react-bootstrap-icons';
import { useParams } from 'react-router-dom';

// Fixed pixel margin around the graph in the exported image
const MARGIN = 30;

const escapeXml = (s) => String(s ?? '').replace(/[<>&"']/g, c => ({
  '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;',
}[c]));

// Bootstrap Icons (same as PRNode.jsx) — 16x16 viewBox, rendered at smaller size in nodes
const SEARCH_ICON_PATHS = '<path fill="#333" d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0"/>';
const EXT_ICON_PATHS = '<path fill="#333" fill-rule="evenodd" d="M8.636 3.5a.5.5 0 0 0-.5-.5H1.5A1.5 1.5 0 0 0 0 4.5v10A1.5 1.5 0 0 0 1.5 16h10a1.5 1.5 0 0 0 1.5-1.5V7.864a.5.5 0 0 0-1 0V14.5a.5.5 0 0 1-.5.5h-10a.5.5 0 0 1-.5-.5v-10a.5.5 0 0 1 .5-.5h6.636a.5.5 0 0 0 .5-.5"/><path fill="#333" fill-rule="evenodd" d="M16 .5a.5.5 0 0 0-.5-.5h-5a.5.5 0 0 0 0 1h3.793L6.146 9.146a.5.5 0 1 0 .708.708L15 1.707V5.5a.5.5 0 0 0 1 0z"/>';

// Wrap long text at word boundaries, ellipsize if it overflows maxLines.
const wrapText = (text, maxCharsPerLine = 38, maxLines = 2) => {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxCharsPerLine && current) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    } else {
      current = next;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  const consumedWordCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
  if (consumedWordCount < words.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.length > maxCharsPerLine - 1
      ? last.slice(0, maxCharsPerLine - 1) + '…'
      : last + '…';
  }
  return lines;
};

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.download = fileName;
    link.href = url;
    link.click();
  } finally {
    // Give the browser time to start reading the download.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

async function renderPng(svg, width, height) {
  // Keep large exports within conservative browser canvas limits.
  const scale = Math.min(1, 4096 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width * scale));
  canvas.height = Math.max(1, Math.floor(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const url = URL.createObjectURL(svg);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG encoding failed')), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function DownloadButton({ fileNameBase, disabled }) {
  const { t } = useLanguage();
  const { getNodes, getEdges } = useReactFlow();
  const { owner, repo } = useParams();
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);

  const buildImage = () => {
    const allNodes = getNodes().filter(node => !node.hidden);
    if (!allNodes.length) return;
    const origin = window.location.origin;

    // Compute tight bounds from measured node dimensions
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of allNodes) {
      const w = n.measured?.width ?? 300;
      const h = n.measured?.height ?? 60;
      minX = Math.min(minX, n.position.x);
      minY = Math.min(minY, n.position.y);
      maxX = Math.max(maxX, n.position.x + w);
      maxY = Math.max(maxY, n.position.y + h);
    }

    const boundsWidth = maxX - minX;
    const boundsHeight = maxY - minY;
    const imageWidth = Math.ceil(boundsWidth) + MARGIN * 2;
    const imageHeight = Math.ceil(boundsHeight) + MARGIN * 2;
    const tx = MARGIN - minX;
    const ty = MARGIN - minY;

    // Generate edges in graph coordinates, independently of viewport/DOM culling.
    const nodesById = new Map(allNodes.map(node => [node.id, node]));
    const edgePathsMarkup = getEdges().filter(edge => !edge.hidden).map(edge => {
      const source = nodesById.get(edge.source);
      const target = nodesById.get(edge.target);
      if (!source || !target) return '';
      const horizontal = source.sourcePosition === 'right';
      const d = dependencyPath({
        sourceX: source.position.x + (source.measured?.width ?? 300) * (horizontal ? 1 : 0.5),
        sourceY: source.position.y + (source.measured?.height ?? 60) * (horizontal ? 0.5 : 1),
        targetX: target.position.x + (horizontal ? 0 : (target.measured?.width ?? 300) / 2),
        targetY: target.position.y + (horizontal ? (target.measured?.height ?? 60) / 2 : 0),
        sourcePosition: source.sourcePosition,
        targetPosition: target.targetPosition,
      });
      return `<path d="${d}" stroke="#b1b1b7" stroke-width="1" fill="none"/>`;
    }).join('\n    ');

    // --- Node rendering ---
    const nodesMarkup = allNodes.map(node => {
      const w = node.measured?.width ?? 300;
      const h = node.measured?.height ?? 60;
      const bg = node.style?.background || '#d1d1d1';
      const isPRNode = node.type === 'prNode';
      const rawTitle = isPRNode ? node.data?.title : node.data?.label;
      const authorLogin = isPRNode ? node.data?.author?.login : null;
      const prNumber = isPRNode ? node.data?.number : null;
      const prByline = [prNumber && `#${prNumber}`, authorLogin && `<${authorLogin}>`].filter(Boolean).join(' ');
      const prUrl = isPRNode ? node.data?.url : null;
      const headRef = node.headRefName;
      const branchUrl = (isPRNode && owner && repo && headRef)
        ? `${origin}/tree/${owner}/${repo}/${encodeURIComponent(headRef)}`
        : null;

      const iconSize = 12;
      const iconPad = 4;

      // Wrap title; reserve ~20px of breathing room inside the node
      const titleLines = wrapText(rawTitle, Math.max(20, Math.floor((w - 24) / 6.5)), prByline ? 2 : 3);
      const lineHeight = 14;
      const totalTextHeight = lineHeight * titleLines.length + (prByline ? lineHeight + 2 : 0);
      const textStartY = (h - totalTextHeight) / 2 + lineHeight - 3;

      const titleTspans = titleLines.map((line, i) => (
        `<tspan x="${w / 2}" dy="${i === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`
      )).join('');

      const titleText = `<text x="${w / 2}" y="${textStartY}" text-anchor="middle" font-family="sans-serif" font-size="12">${titleTspans}</text>`;

      const bylineText = prByline
        ? `<text x="${w / 2}" y="${textStartY + lineHeight * titleLines.length + 2}" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#333">${escapeXml(prByline)}</text>`
        : '';

      // Two icons, bottom-right corner of the node (away from the title text)
      const iconY = h - iconSize - iconPad;
      const extIconX = w - iconPad - iconSize;
      const searchIconX = extIconX - iconPad - iconSize;
      const iconScale = iconSize / 16;

      const searchIconGraphic = `<g transform="translate(${searchIconX}, ${iconY}) scale(${iconScale})">${SEARCH_ICON_PATHS}</g>`;
      const extIconGraphic = `<g transform="translate(${extIconX}, ${iconY}) scale(${iconScale})">${EXT_ICON_PATHS}</g>`;

      // Each icon gets its own <a> wrapping the graphic + a transparent click-padding rect
      const clickPad = 2;
      const searchAnchor = branchUrl ? `<a href="${escapeXml(branchUrl)}">
      <rect x="${searchIconX - clickPad}" y="${iconY - clickPad}" width="${iconSize + clickPad * 2}" height="${iconSize + clickPad * 2}" fill="transparent"/>
      ${searchIconGraphic}
    </a>` : searchIconGraphic;

      const extAnchor = prUrl ? `<a href="${escapeXml(prUrl)}" target="_blank" rel="noopener noreferrer">
      <rect x="${extIconX - clickPad}" y="${iconY - clickPad}" width="${iconSize + clickPad * 2}" height="${iconSize + clickPad * 2}" fill="transparent"/>
      ${extIconGraphic}
    </a>` : extIconGraphic;

      const iconsLayer = isPRNode ? `\n    ${searchAnchor}\n    ${extAnchor}` : '';

      return `<g opacity="${node.style?.opacity ?? 1}" transform="translate(${node.position.x}, ${node.position.y})">
    <rect width="${w}" height="${h}" rx="8" ry="8" fill="${bg}" stroke="black" stroke-width="1"/>
    ${titleText}${bylineText ? `\n    ${bylineText}` : ''}${iconsLayer}
  </g>`;
    }).join('\n  ');

    // --- Compose final SVG ---
    const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${imageWidth}" height="${imageHeight}" viewBox="0 0 ${imageWidth} ${imageHeight}">
  <rect width="${imageWidth}" height="${imageHeight}" fill="#ffffff"/>
  <g transform="translate(${tx}, ${ty})">
    <g class="edges">
    ${edgePathsMarkup}
    </g>
    <g class="nodes">
  ${nodesMarkup}
    </g>
  </g>
</svg>`;

    return {
      svg: new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }),
      width: imageWidth,
      height: imageHeight,
    };
  };

  const onSelect = async (format) => {
    if (downloading) return;
    setFailed(false);
    setDownloading(true);
    try {
      const image = buildImage();
      if (!image) return;
      const { svg, width, height } = image;
      const blob = format === 'png' ? await renderPng(svg, width, height) : svg;
      downloadBlob(blob, `${fileNameBase}.${format}`);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dropdown align="end" onSelect={onSelect} className="tree-download">
      <Dropdown.Toggle id="tree-download-format" variant="" className="tree-action-btn" disabled={disabled}>
        {t('Download Image')} <Download aria-hidden="true" />
      </Dropdown.Toggle>
      <Dropdown.Menu role="menu">
        <Dropdown.Item as="button" type="button" role="menuitem" eventKey="svg" disabled={downloading}>SVG</Dropdown.Item>
        <Dropdown.Item as="button" type="button" role="menuitem" eventKey="png" disabled={downloading}>PNG</Dropdown.Item>
      </Dropdown.Menu>
      {failed && !disabled && <div className="tree-download-error" role="alert">{t('Could not download the image. Please try again.')}</div>}
    </Dropdown>
  );
}

export default DownloadButton;