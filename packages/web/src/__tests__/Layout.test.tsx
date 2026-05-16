import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Layout } from '../components/layout/Layout.js';
import { Sidebar } from '../components/layout/Sidebar.js';

describe('Layout', () => {
  test('renders sidebar and main content area', () => {
    render(
      <Layout>
        <div data-testid="content">Test Content</div>
      </Layout>
    );
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    expect(screen.getByTestId('content')).toBeInTheDocument();
  });

  test('sidebar has fixed width class for desktop', () => {
    render(
      <Layout>
        <div>content</div>
      </Layout>
    );
    const sidebar = screen.getByRole('complementary');
    expect(sidebar).toHaveClass('w-[280px]');
  });
});

describe('Sidebar', () => {
  test('renders new chat button and sections', () => {
    render(<Sidebar />);
    expect(screen.getByText('新对话')).toBeInTheDocument();
    expect(screen.getByText('Sessions')).toBeInTheDocument();
    expect(screen.getByText('Projects')).toBeInTheDocument();
  });
});
