import React from 'react';
import type { Preview } from '@storybook/react-vite';
import { Agentation } from 'agentation';
import '../src/styles.css';
const preview: Preview = {
  parameters: { layout: 'fullscreen', viewport: { options: { phone: { name: 'スマホ (390 × 844)', styles: { width: '390px', height: '844px' }, type: 'mobile' }, desktop: { name: 'デスクトップ', styles: { width: '1440px', height: '1000px' }, type: 'desktop' } } } },
  initialGlobals: { viewport: { value: 'phone', isRotated: false } },
  decorators: [Story => <><Story/><Agentation className="annotation-toolbar" /></>],
};
export default preview;
