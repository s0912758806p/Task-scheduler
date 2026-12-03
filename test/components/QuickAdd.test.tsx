// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/client/i18n';
import { QuickAdd } from '@/components/QuickAdd/QuickAdd';
import { TODAY } from '../fixtures/tasks';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(cleanup);

function setup() {
  const onCreate = vi.fn();
  render(<QuickAdd status="todo" label="待處理" today={TODAY} onCreate={onCreate} />);
  const input = screen.getByPlaceholderText('快速新增…試試「!高 #前端 明天」') as HTMLInputElement;
  return { onCreate, input };
}

describe('QuickAdd', () => {
  it('previews the parsed chips and creates the task on Enter, then clears', () => {
    const { onCreate, input } = setup();

    fireEvent.change(input, { target: { value: '修 bug !高 #前端 明天' } });
    expect(screen.getByText('優先級 高')).toBeTruthy();
    expect(screen.getByText('#前端')).toBeTruthy();
    expect(screen.getByText('明天 · 11月24日')).toBeTruthy();
    expect(screen.getByText('↵ 新增')).toBeTruthy();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCreate).toHaveBeenCalledWith({
      title: '修 bug',
      priority: 1,
      tags: ['前端'],
      dueDate: '2026-11-24',
      status: 'todo',
    });
    expect(input.value).toBe('');
    expect(screen.queryByText('↵ 新增')).toBeNull();
  });

  it('does nothing on Enter when the title is empty', () => {
    const { onCreate, input } = setup();

    fireEvent.change(input, { target: { value: '!高' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onCreate).not.toHaveBeenCalled();
    expect(input.value).toBe('!高');
  });

  it('ignores the Enter that confirms an IME composition', () => {
    const { onCreate, input } = setup();

    fireEvent.change(input, { target: { value: '修 bug' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });

    expect(onCreate).not.toHaveBeenCalled();
  });

  it("ignores Safari's composition-confirming Enter (isComposing false, keyCode 229)", () => {
    const { onCreate, input } = setup();

    fireEvent.change(input, { target: { value: '修 bug' } });
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229, isComposing: false });

    expect(onCreate).not.toHaveBeenCalled();
    expect(input.value).toBe('修 bug');

    fireEvent.keyDown(input, { key: 'Enter' }); // the Enter after the composition creates it
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('Esc clears the input and claims the key (preventDefault)', () => {
    const { input } = setup();

    fireEvent.change(input, { target: { value: '修 bug #前端' } });
    const notPrevented = fireEvent.keyDown(input, { key: 'Escape' });

    expect(input.value).toBe('');
    expect(notPrevented).toBe(false);
  });

  it('in English: English placeholder, label and chips', () => {
    const onCreate = vi.fn();
    render(
      <I18nProvider locale="en">
        <QuickAdd status="todo" label="To do" today={TODAY} onCreate={onCreate} />
      </I18nProvider>,
    );
    const input = screen.getByRole('textbox', { name: 'Quick add to To do' }) as HTMLInputElement;
    expect(input.placeholder).toMatch(/^Quick add/);
    expect(/[一-鿿]/.test(input.placeholder)).toBe(false);

    fireEvent.change(input, { target: { value: 'Fix !high tomorrow' } });
    expect(screen.getByText('Priority High')).toBeTruthy();
    expect(screen.getByText('↵ Add')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ title: 'Fix', priority: 1 }));
  });
});
