import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AnnotationEditOverlay } from './AnnotationEditOverlay';
import { useAppStore } from '../../../stores/appStore';

describe('AnnotationEditOverlay', () => {
  const mockSetAnnotationEditMode = vi.fn();
  const mockSetActiveAnnotationSubTool = vi.fn();
  const mockSetDefaultAnnotationColor = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useAppStore.setState({
      language: 'en',
      isAnnotationEditMode: false,
      isCustomUiMode: false,
      activeAnnotationSubTool: 'point',
      allowedAnnotationSubTools: null,
      defaultAnnotationColor: '#3B82F6',
      selectedAnnotationIds: [],
      annotationObjects: {},
      setAnnotationEditMode: mockSetAnnotationEditMode,
      setActiveAnnotationSubTool: mockSetActiveAnnotationSubTool,
      setDefaultAnnotationColor: mockSetDefaultAnnotationColor,
    });
  });

  it('renders nothing when not in annotation edit mode', () => {
    const { container } = render(<AnnotationEditOverlay />);
    expect(container.firstChild).toBeNull();
  });

  it('renders overlay banner when in annotation edit mode', () => {
    useAppStore.setState({ isAnnotationEditMode: true });
    render(<AnnotationEditOverlay />);
    expect(screen.getByText('Annotation Placement & Editing')).toBeInTheDocument();
    expect(screen.getByText('Point')).toBeInTheDocument();
    expect(screen.getByText('Oriented')).toBeInTheDocument();
    expect(screen.getByText('Line')).toBeInTheDocument();
    expect(screen.getByText('Rectangle')).toBeInTheDocument();
    expect(screen.getByText('Circle')).toBeInTheDocument();

    const doneButton = screen.getByTitle('Exit placement mode');
    fireEvent.click(doneButton);
    expect(mockSetAnnotationEditMode).toHaveBeenCalledWith(false);
  });

  it('filters tools when allowedAnnotationSubTools is provided', () => {
    useAppStore.setState({
      isAnnotationEditMode: true,
      isCustomUiMode: true,
      allowedAnnotationSubTools: ['point', 'rect'],
    });
    render(<AnnotationEditOverlay />);
    expect(screen.getByText('Point')).toBeInTheDocument();
    expect(screen.getByText('Rectangle')).toBeInTheDocument();
    expect(screen.getByText('Select')).toBeInTheDocument();
    expect(screen.queryByText('Oriented')).not.toBeInTheDocument();
    expect(screen.queryByText('Line')).not.toBeInTheDocument();
    expect(screen.queryByText('Circle')).not.toBeInTheDocument();
  });

  it('shows all tools in standard UI when allowedAnnotationSubTools remains set', () => {
    useAppStore.setState({
      isAnnotationEditMode: true,
      isCustomUiMode: false,
      allowedAnnotationSubTools: ['point'],
    });
    render(<AnnotationEditOverlay />);
    expect(screen.getByText('Point')).toBeInTheDocument();
    expect(screen.getByText('Oriented')).toBeInTheDocument();
    expect(screen.getByText('Line')).toBeInTheDocument();
    expect(screen.getByText('Rectangle')).toBeInTheDocument();
    expect(screen.getByText('Circle')).toBeInTheDocument();
    expect(screen.getByText('Select')).toBeInTheDocument();
  });

  it('shows Japanese text when the language is Japanese', () => {
    useAppStore.setState({ isAnnotationEditMode: true, language: 'ja' });
    render(<AnnotationEditOverlay />);
    expect(screen.getByText('アノテーション配置・編集モード')).toBeInTheDocument();
  });

  it('automatically exits annotation edit mode when activeTool is switched to non-select tool', () => {
    useAppStore.setState({ isAnnotationEditMode: true });
    expect(useAppStore.getState().isAnnotationEditMode).toBe(true);

    useAppStore.getState().setActiveTool('add_point');
    expect(useAppStore.getState().isAnnotationEditMode).toBe(false);

    useAppStore.setState({ isAnnotationEditMode: true });
    useAppStore.getState().setActiveTool('add_generator');
    expect(useAppStore.getState().isAnnotationEditMode).toBe(false);
  });

  it('automatically exits annotation edit mode when map edit mode is enabled', () => {
    useAppStore.setState({ isAnnotationEditMode: true });
    expect(useAppStore.getState().isAnnotationEditMode).toBe(true);

    useAppStore.getState().setMapEditMode(true);
    expect(useAppStore.getState().isAnnotationEditMode).toBe(false);
  });
});
