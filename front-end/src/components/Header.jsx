import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authRequest } from '../api/auth.js'
import './Header.css'

function Header() {
    const [menuOpen, setMenuOpen] = useState(false)
    const navigate = useNavigate()

    async function signOut(event) {
        event.preventDefault()
        setMenuOpen(false)
        await authRequest('logout', {}).catch(() => {})
        navigate('/')
    }

    return (
        <header className="hub-header">
            <button
                className="hub-menu-button"
                type="button"
                aria-label="Open menu"
                aria-expanded={menuOpen}
                aria-controls="hub-menu"
                onClick={() => setMenuOpen(!menuOpen)}
            >
                <img src="/logo_black.png" alt="" />
            </button>
            <span className="hub-header-title"></span>
            {menuOpen && (
                <nav className="hub-menu" id="hub-menu" aria-label="Menu">
                    <Link to="/" onClick={signOut}>Sign Out</Link>
                    {/*
                    <Link to="/scan" onClick={() => setMenuOpen(false)}>Scan a QR Code</Link>
                    */}
                    <Link to="/developer" onClick={() => setMenuOpen(false)}>Developer Hub</Link>
                    <Link to="/playtester" onClick={() => setMenuOpen(false)}>Playtester Hub</Link>
                </nav>
            )}
        </header>
    )
}

export default Header
