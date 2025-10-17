/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {GoogleGenAI} from '@google/genai';
import {marked} from 'marked';

// --- Parallax Renderer ---
class ParallaxRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private positionBuffer: WebGLBuffer;
  private texCoordBuffer: WebGLBuffer;
  private imageTexture: WebGLTexture;
  private depthTexture: WebGLTexture;
  private mouse = {x: 0, y: 0};
  private uMouse: WebGLUniformLocation;
  private uStrength: WebGLUniformLocation;
  private uImage: WebGLUniformLocation;
  private uDepth: WebGLUniformLocation;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl')!;
    if (!this.gl) throw new Error('WebGL not supported');

    this.program = this.createProgram(this.vertexShaderSource, this.fragmentShaderSource);
    this.gl.useProgram(this.program);
    
    this.positionBuffer = this.createBuffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    this.texCoordBuffer = this.createBuffer(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]));

    this.imageTexture = this.createTexture();
    this.depthTexture = this.createTexture();
    
    this.uMouse = this.gl.getUniformLocation(this.program, 'u_mouse')!;
    this.uStrength = this.gl.getUniformLocation(this.program, 'u_strength')!;
    this.uImage = this.gl.getUniformLocation(this.program, 'u_image')!;
    this.uDepth = this.gl.getUniformLocation(this.program, 'u_depth')!;

    this.gl.uniform1f(this.uStrength, 0.02); // Default strength (0.5 * 0.04)

    window.addEventListener('mousemove', this.onMouseMove.bind(this));
    this.render();
  }
  
  public setStrength(strength: number) {
    this.gl.uniform1f(this.uStrength, strength);
  }
  
  private onMouseMove(e: MouseEvent) {
    this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }

  async updateImages(imageSrc: string, depthSrc: string) {
    await Promise.all([
      this.loadImageToTexture(imageSrc, this.imageTexture),
      this.loadImageToTexture(depthSrc, this.depthTexture),
    ]);
  }
  
  private render() {
    this.resizeCanvas();
    this.gl.viewport(0, 0, this.gl.canvas.width, this.gl.canvas.height);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    
    this.setAttribute('a_position', this.positionBuffer);
    this.setAttribute('a_texCoord', this.texCoordBuffer);
    
    this.gl.uniform2f(this.uMouse, this.mouse.x, this.mouse.y);

    this.gl.activeTexture(this.gl.TEXTURE0);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.imageTexture);
    this.gl.uniform1i(this.uImage, 0);

    this.gl.activeTexture(this.gl.TEXTURE1);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.depthTexture);
    this.gl.uniform1i(this.uDepth, 1);

    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);

    requestAnimationFrame(this.render.bind(this));
  }
  
  // WebGL Helper Methods
  private createProgram(vs: string, fs: string) {
    const p = this.gl.createProgram()!;
    this.gl.attachShader(p, this.createShader(this.gl.VERTEX_SHADER, vs));
    this.gl.attachShader(p, this.createShader(this.gl.FRAGMENT_SHADER, fs));
    this.gl.linkProgram(p);
    if (!this.gl.getProgramParameter(p, this.gl.LINK_STATUS)) {
      throw new Error(this.gl.getProgramInfoLog(p)!);
    }
    return p;
  }
  private createShader(type: number, source: string) {
    const s = this.gl.createShader(type)!;
    this.gl.shaderSource(s, source);
    this.gl.compileShader(s);
    if (!this.gl.getShaderParameter(s, this.gl.COMPILE_STATUS)) {
      throw new Error(this.gl.getShaderInfoLog(s)!);
    }
    return s;
  }
  private createBuffer(data: Float32Array) {
    const b = this.gl.createBuffer()!;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, b);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, data, this.gl.STATIC_DRAW);
    return b;
  }
  private createTexture() {
      const t = this.gl.createTexture()!;
      this.gl.bindTexture(this.gl.TEXTURE_2D, t);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
      return t;
  }
  private loadImageToTexture(url: string, texture: WebGLTexture) {
    return new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      img.onload = () => {
        this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
        this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, img);
        resolve();
      };
    });
  }
  private setAttribute(name: string, buffer: WebGLBuffer) {
    const loc = this.gl.getAttribLocation(this.program, name);
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buffer);
    this.gl.enableVertexAttribArray(loc);
    this.gl.vertexAttribPointer(loc, 2, this.gl.FLOAT, false, 0, 0);
  }
  private resizeCanvas() {
      if (this.canvas.width !== this.canvas.clientWidth || this.canvas.height !== this.canvas.clientHeight) {
          this.canvas.width = this.canvas.clientWidth;
          this.canvas.height = this.canvas.clientHeight;
      }
  }

  private vertexShaderSource = `
    attribute vec2 a_position;
    attribute vec2 a_texCoord;
    varying vec2 v_texCoord;
    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
      v_texCoord = a_texCoord;
    }
  `;
  private fragmentShaderSource = `
    precision mediump float;
    varying vec2 v_texCoord;
    uniform sampler2D u_image;
    uniform sampler2D u_depth;
    uniform vec2 u_mouse;
    uniform float u_strength;
    void main() {
      float depth = texture2D(u_depth, v_texCoord).r;
      vec2 offset = u_mouse * (depth - 0.5) * u_strength;
      gl_FragColor = texture2D(u_image, v_texCoord - offset);
    }
  `;
}


// --- App Logic ---
interface Scene {
  imageSrc: string;
  depthMapSrc: string;
  text: string;
}

let scenes: Scene[] = [];
let currentSceneIndex = 0;

// TTS variables
let ttsUtterance: SpeechSynthesisUtterance;
let speechVolume = 0.8; // Default volume

// DOM elements
const promptInput = document.getElementById('prompt-input') as HTMLInputElement;
const generateButton = document.getElementById('generate-button') as HTMLButtonElement;
const buttonText = document.querySelector('.button-text') as HTMLSpanElement;
const spinner = document.querySelector('.spinner') as HTMLElement;
const canvas = document.getElementById('parallax-canvas') as HTMLCanvasElement;
const fadeOverlay = document.getElementById('fade-overlay');
const storyCarousel = document.getElementById('story-carousel');
const storyDisplay = document.getElementById('story-display');
const storyText = document.getElementById('story-text');
const prevButton = document.getElementById('prev-button') as HTMLButtonElement;
const nextButton = document.getElementById('next-button') as HTMLButtonElement;
const parallaxSlider = document.getElementById('parallax-slider') as HTMLInputElement;
const volumeSlider = document.getElementById('volume-slider') as HTMLInputElement;


// Renderer
let renderer: ParallaxRenderer;
try {
  renderer = new ParallaxRenderer(canvas);
} catch (e) {
  console.error(e);
  alert('Sorry, your browser does not support WebGL, which is required for this experience.');
}

// TTS Initialization
function initTTS() {
  if ('speechSynthesis' in window) {
    ttsUtterance = new SpeechSynthesisUtterance();
    ttsUtterance.volume = speechVolume;
    ttsUtterance.rate = 0.9; // Slightly slower for a gentle pace
    ttsUtterance.pitch = 1;

    const setVoice = () => {
        const voices = speechSynthesis.getVoices();
        let selectedVoice = voices.find(voice => voice.name.includes('Google US English') && voice.name.includes('Female'));
        if (!selectedVoice) {
            selectedVoice = voices.find(voice => voice.lang.startsWith('en-US') && voice.name.toLowerCase().includes('female'));
        }
        if (!selectedVoice) {
            selectedVoice = voices.find(voice => voice.lang.startsWith('en-US'));
        }
        ttsUtterance.voice = selectedVoice || voices[0];
    };

    setVoice();
    if (speechSynthesis.onvoiceschanged !== undefined) {
      speechSynthesis.onvoiceschanged = setVoice;
    }
  } else {
    console.error('Text-to-Speech not supported in this browser.');
    // Hide volume slider if TTS is not supported
    const volumeContainer = document.querySelector('.slider-container.right');
    if (volumeContainer) (volumeContainer as HTMLElement).style.display = 'none';
  }
}

async function displayScene(index: number) {
  if (!scenes[index] || !fadeOverlay || !storyText || !renderer) return;

  fadeOverlay.style.opacity = '1';
  await new Promise(resolve => setTimeout(resolve, 400));

  const scene = scenes[index];
  await renderer.updateImages(scene.imageSrc, scene.depthMapSrc);
  storyText.innerHTML = await marked.parse(scene.text);
  storyText.scrollTop = 0;

  // Narrate text
  if (ttsUtterance && scene.text) {
    speechSynthesis.cancel(); // Stop any previous speech
    ttsUtterance.text = scene.text;
    ttsUtterance.volume = speechVolume; // Apply current volume
    speechSynthesis.speak(ttsUtterance);
  }

  fadeOverlay.style.opacity = '0';
}

async function generateContentFrom(prompt: string) {
  scenes = [];
  currentSceneIndex = 0;
  if(storyCarousel) storyCarousel.style.visibility = 'hidden';
  if(storyDisplay) storyDisplay.style.opacity = '0';

  const ai = new GoogleGenAI({apiKey: process.env.API_KEY});
  const response = await ai.models.generateContentStream({
    model: 'gemini-2.5-flash-image',
    contents: prompt,
  });

  let currentText = '';
  let currentImageSrc = '';

  for await (const chunk of response) {
    const text = chunk.text;
    if (text) {
        currentText += text;
    }

    if (chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data) {
        const src = `data:image/png;base64,${chunk.candidates[0].content.parts[0].inlineData.data}`;
        if (currentImageSrc === '') {
            // This is a main image.
            currentImageSrc = src;
        } else {
            // This is a depth map. A scene is complete.
            const newScene: Scene = {
                imageSrc: currentImageSrc,
                depthMapSrc: src,
                text: currentText,
            };
            scenes.push(newScene);

            // Reset for the next scene
            currentImageSrc = '';
            currentText = '';

            if (scenes.length === 1) { // First scene ready
                await renderer.updateImages(newScene.imageSrc, newScene.depthMapSrc);
                if(storyDisplay && storyText) {
                    storyDisplay.style.opacity = '1';
                    storyText.innerHTML = await marked.parse(newScene.text);
                }
            }
        }
    }
  }
  // After the loop, if there's any leftover text, append it to the last scene.
  if (currentText && scenes.length > 0) {
      scenes[scenes.length - 1].text += currentText;
      if (currentSceneIndex === scenes.length - 1 && storyText) {
          storyText.innerHTML = await marked.parse(scenes[scenes.length - 1].text);
      }
  }
  // Handle a dangling image that didn't get a depth map
  if (currentImageSrc) {
      const newScene: Scene = {
          imageSrc: currentImageSrc,
          // Provide a neutral, black placeholder depth map
          depthMapSrc: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
          text: currentText,
      };
      scenes.push(newScene);
      if (scenes.length === 1) {
          await renderer.updateImages(newScene.imageSrc, newScene.depthMapSrc);
          if(storyDisplay && storyText) {
              storyDisplay.style.opacity = '1';
              storyText.innerHTML = await marked.parse(newScene.text);
          }
      }
  }


  if (scenes.length > 0) {
    if (scenes.length > 1 && storyCarousel) {
      storyCarousel.style.visibility = 'visible';
    }
    // For single-scene stories, still show the display
    if (scenes.length >= 1 && storyDisplay) {
        storyDisplay.style.opacity = '1';
    }
  } else {
    if(storyText && storyDisplay) {
        storyText.innerHTML = 'Sorry, I could not generate a story with images from that prompt.';
        storyDisplay.style.opacity = '1';
    }
  }
}

function setupUI() {
  if (!promptInput || !generateButton || !storyCarousel || !prevButton || !nextButton || !storyDisplay || !parallaxSlider || !volumeSlider) return;

  promptInput.value =
    'Generate a story with at least 5 scenes about a cute baby turtle in a 3d digital art style. For each scene, first generate an image, then generate its depth map. The depth map should have high contrast to maximize the 3d effect.';

  const handleGeneration = async () => {
    const prompt = promptInput.value;
    if (!prompt) {
      alert('Please enter a prompt.');
      return;
    }

    speechSynthesis.cancel(); // Stop speech on new generation
    if (storyText) storyText.innerHTML = '';
    if (storyCarousel) storyCarousel.style.visibility = 'hidden';
    buttonText.textContent = 'Generating...';
    spinner.style.display = 'block';
    generateButton.disabled = true;
    promptInput.disabled = true;

    try {
      await generateContentFrom(prompt);
    } catch (e) {
      const error = e as Error;
      if (storyText && storyDisplay) {
        storyText.innerHTML = `<p><strong>Error:</strong></p><p>${error.message}</p>`;
        storyDisplay.style.opacity = '1';
      }
      console.error(error);
    } finally {
      buttonText.textContent = 'Generate';
      spinner.style.display = 'none';
      generateButton.disabled = false;
      promptInput.disabled = false;
    }
  };

  generateButton.addEventListener('click', handleGeneration);
  promptInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleGeneration(); });

  // Slider Controls
  parallaxSlider.addEventListener('input', (e) => {
    if (renderer) {
      const target = e.target as HTMLInputElement;
      // Scale slider value (0-1) to a suitable strength (0-0.04)
      renderer.setStrength(parseFloat(target.value) * 0.04);
    }
  });

  volumeSlider.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement;
    speechVolume = parseFloat(target.value);
    // The new volume will be applied the next time speech is initiated in displayScene
  });

  nextButton.addEventListener('click', () => {
    currentSceneIndex = (currentSceneIndex + 1) % scenes.length;
    displayScene(currentSceneIndex);
  });

  prevButton.addEventListener('click', () => {
    currentSceneIndex = (currentSceneIndex - 1 + scenes.length) % scenes.length;
    displayScene(currentSceneIndex);
  });
}

initTTS(); // Initialize Text-to-Speech
setupUI();