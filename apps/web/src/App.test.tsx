import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'

afterEach(cleanup)

describe('App', () => {
  it('renders the counter at zero', () => {
    render(<App />)

    expect(screen.getByRole('button', { name: 'Count is 0' }).textContent).toBe('Count is 0')
  })

  it('increments the count on consecutive clicks', () => {
    render(<App />)

    const counter = screen.getByRole('button', { name: 'Count is 0' })
    fireEvent.click(counter)
    expect(counter.textContent).toBe('Count is 1')

    fireEvent.click(counter)
    expect(counter.textContent).toBe('Count is 2')
  })

  it('resets the counter when the component mounts again', () => {
    const { unmount } = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Count is 0' }))
    expect(screen.getByRole('button', { name: 'Count is 1' }).textContent).toBe('Count is 1')

    unmount()
    render(<App />)

    expect(screen.getByRole('button', { name: 'Count is 0' }).textContent).toBe('Count is 0')
    expect(screen.queryByRole('button', { name: 'Count is 1' })).toBeNull()
  })
})
