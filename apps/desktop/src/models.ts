export interface ModelFile {
  name: string;
  url: string;
  size: number;
  sha256: string;
}

const hf = (repo: string, revision: string, name: string) => `https://huggingface.co/${repo}/resolve/${revision}/${name}`;

const INTERN = ['bombdefuser-124/Intern-Decision-2B-GGUF', '5f8c32920c04d58f34dee6f8f1c4d8e3726230df'] as const;
const QWEN = ['ggml-org/Qwen3.5-0.8B-GGUF', '1c0b5292de5ccd62235595d1557c0d70d46c3d9d'] as const;

export const MODELS = {
  /** Intern-Decision-2B (Apache 2.0), by Shanghai AI Laboratory: picks between options, and was trained on images. */
  decider: {
    name: 'intern-decision-2b-q8_0.gguf',
    url: hf(...INTERN, 'intern-decision-2b-q8_0.gguf'),
    size: 2012012512,
    sha256: 'dbb4674c44de5aa66f78261a7e4e7f539d32ebde1af879d5ed6c2dc35da55e32',
  },
  deciderVision: {
    name: 'intern-decision-2b-mmproj-f16.gguf',
    url: hf(...INTERN, 'mmproj-f16.gguf'),
    size: 668227072,
    sha256: 'a64831daa9fcf5a531709a2ff605371b014696eb09ceb003d6dcfc467c0a736a',
  },
  /** Qwen3.5-0.8B (Apache 2.0): writes the one-line description. */
  writer: {
    name: 'Qwen3.5-0.8B-Q8_0.gguf',
    url: hf(...QWEN, 'Qwen3.5-0.8B-Q8_0.gguf'),
    size: 833590240,
    sha256: '49738991d8d1441056f9048043a518bf61ff8c83bb51eed9b621358f7797da30',
  },
  writerVision: {
    name: 'mmproj-Qwen3.5-0.8B-Q8_0.gguf',
    url: hf(...QWEN, 'mmproj-Qwen3.5-0.8B-Q8_0.gguf'),
    size: 115923616,
    sha256: '6c956be1be0cedf25f0c0452c0ec3d084608a5207ffca064f28ced88ace4d84d',
  },
} satisfies Record<string, ModelFile>;

/** Always on the computer: without it the app cannot recognise anything. */
export const DECIDER_FILES: ModelFile[] = [MODELS.decider, MODELS.deciderVision];
/** Only while the user wants descriptions. */
export const WRITER_FILES: ModelFile[] = [MODELS.writer, MODELS.writerVision];
export const MODEL_FILES: ModelFile[] = [...DECIDER_FILES, ...WRITER_FILES];

export const sizeOf = (files: ModelFile[]) => files.reduce((n, f) => n + f.size, 0);
