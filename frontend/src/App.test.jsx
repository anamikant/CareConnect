import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

describe('App placeholder', () => {
  it('shows the CareConnect brand', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'CareConnect' })).toBeTruthy();
    expect(screen.getByAltText('CareConnect')).toBeTruthy();
  });
});
