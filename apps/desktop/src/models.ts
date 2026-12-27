export interface ModelFile {
  name: string;
  url: string;
  size: number;
  sha256: string;
}

const hf = (repo: string, revision: string, name: string) => `https://huggingface.co/${repo}/resolve/${revision}/${name}`;

/** Jeff: an open decision model (Apache 2.0) by Mathias Strasser, built on Qwen3.5-0.8B. */
const jeff: ModelFile = {
  name: 'jeff-0.8b-q4_k_m.gguf',
  url: hf('ZephClick/jeff-qwen3.5-0.8b-gguf', '6ca3b3f27af7c8dbb53615d0d78dfbbb5cb88562', 'jeff-0.8b-q4_k_m.gguf'),
  size: 972303808,
  sha256: 'c6c8b029acd8da2f825b5f6f5d7e9a7eb055e36015c721971276c3a28e854413',
};

/** Qwen3.5-0.8B (Apache 2.0): writes the one-line description. */
const qwen: ModelFile = {
  name: 'Qwen3.5-0.8B-Q8_0.gguf',
  url: hf('ggml-org/Qwen3.5-0.8B-GGUF', '1c0b5292de5ccd62235595d1557c0d70d46c3d9d', 'Qwen3.5-0.8B-Q8_0.gguf'),
  size: 833590240,
  sha256: '49738991d8d1441056f9048043a518bf61ff8c83bb51eed9b621358f7797da30',
};

/** Qwen's vision encoder. Jeff kept its base model's embedding space, so it gives eyes to both. */
const vision: ModelFile = {
  name: 'mmproj-Qwen3.5-0.8B-Q8_0.gguf',
  url: hf('ggml-org/Qwen3.5-0.8B-GGUF', '1c0b5292de5ccd62235595d1557c0d70d46c3d9d', 'mmproj-Qwen3.5-0.8B-Q8_0.gguf'),
  size: 115923616,
  sha256: '6c956be1be0cedf25f0c0452c0ec3d084608a5207ffca064f28ced88ace4d84d',
};

export const MODEL_FILES = [jeff, qwen, vision];
export const MODELS = { jeff, qwen, vision };
