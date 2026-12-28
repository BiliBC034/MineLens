export interface ModelFile {
  name: string;
  url: string;
  size: number;
  sha256: string;
}

const hf = (repo: string, revision: string, name: string) => `https://huggingface.co/${repo}/resolve/${revision}/${name}`;

const INTERN = ['bombdefuser-124/Intern-Decision-2B-GGUF', '5f8c32920c04d58f34dee6f8f1c4d8e3726230df'] as const;

export const MODELS = {
  /**
   * Intern-Decision-2B (Apache 2.0), by Shanghai AI Laboratory: picks between options, and was trained on images. It also
   * writes the descriptions, better than Qwen3.5-0.8B, which did it until 0.6.
   */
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
} satisfies Record<string, ModelFile>;

/** Without them the app cannot recognise anything. */
export const MODEL_FILES: ModelFile[] = [MODELS.decider, MODELS.deciderVision];

export const sizeOf = (files: ModelFile[]) => files.reduce((n, f) => n + f.size, 0);
