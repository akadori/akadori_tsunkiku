import type { Meta, StoryObj } from '@storybook/react-vite';
import { App, sampleLists } from './App';
const meta = {
  title: 'つんきく/画面',
  component: App,
  args: { persist: false },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Mobile: Story = { name: 'スマホ · ページを聴く', globals: { viewport: { value: 'phone', isRotated: false } } };
export const Selected: Story = { name: '文章を選択した状態', args: { initialLists: sampleLists, initialSelection: '目を休めても、好奇心はそのままに。' } };
export const Collection: Story = { name: 'リストのある状態', args: { initialLists: sampleLists, initialView: 'list' } };

export const Settings: Story = { name: 'スマホ · 声と保存のパネル', args: { initialLists: sampleLists, initialSelection: '目を休めても、好奇心はそのままに。', initialSettingsOpen: true } };
export const Desktop: Story = { name: 'デスクトップ', args: { initialLists: sampleLists }, globals: { viewport: { value: 'desktop', isRotated: false } } };

export const Extraction: Story = { name: 'スマホ · 抽出モデルの編集', args: { initialModelEditorOpen: true } };
