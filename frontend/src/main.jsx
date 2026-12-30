
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Gate from './LoginPage.jsx'
import './theme.css'

document.documentElement.dataset.theme = localStorage.getItem('depmap_theme') || 'dark'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Gate />
  </StrictMode>,
)


