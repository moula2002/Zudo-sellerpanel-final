import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { Mail, Lock, Loader2, Store, Eye, EyeOff } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [locations, setLocations] = useState([]);
  const [selectedLocation, setSelectedLocation] = useState('');
  const [resolvingLocations, setResolvingLocations] = useState(false);
  const [locationResolved, setLocationResolved] = useState(false);
  const navigate = useNavigate();

  // Resolve ONLY the location(s) assigned by Admin when seller enters email and password
  useEffect(() => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@') || !password) {
      setLocations([]);
      setSelectedLocation('');
      setLocationResolved(false);
      setResolvingLocations(false);
      return;
    }

    let cancelled = false;
    setResolvingLocations(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.post(
          '/sellers/resolve-locations',
          { email: cleanEmail, password },
          { headers: { 'x-location': 'global' } }
        );
        if (cancelled) return;
        const matched = Array.isArray(data?.locations) ? data.locations : [];
        setLocations(matched);
        setLocationResolved(true);
        if (matched.length === 1) {
          setSelectedLocation(matched[0].dbName || matched[0].name || '');
        } else {
          setSelectedLocation((prev) =>
            matched.some((l) => (l.dbName || l.name) === prev) ? prev : ''
          );
        }
      } catch (err) {
        if (!cancelled) {
          setLocations([]);
          setSelectedLocation('');
          setLocationResolved(true);
        }
      } finally {
        if (!cancelled) {
          setResolvingLocations(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [email, password]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Clear any existing token to prevent the backend from rejecting the login request due to an expired token
    localStorage.removeItem('zudo_seller_token');

    try {
      let availableLocations = locations;
      let chosenLocValue = selectedLocation;

      // Handle immediate Enter key press before debounce resolves
      if (availableLocations.length === 0) {
        const { data: resolved } = await api.post(
          '/sellers/resolve-locations',
          { email: email.trim(), password },
          { headers: { 'x-location': 'global' } }
        );
        availableLocations = Array.isArray(resolved?.locations) ? resolved.locations : [];
        setLocations(availableLocations);
        setLocationResolved(true);

        if (availableLocations.length === 0) {
          setError('Invalid email or password');
          setLoading(false);
          return;
        }

        if (availableLocations.length === 1) {
          chosenLocValue = availableLocations[0].dbName || availableLocations[0].name || '';
          setSelectedLocation(chosenLocValue);
        } else if (!chosenLocValue) {
          setError('Please select your assigned location');
          setLoading(false);
          return;
        }
      }

      if (!chosenLocValue) {
        setError('Please select your assigned location');
        setLoading(false);
        return;
      }

      const locObj = availableLocations.find(
        (l) => l.dbName === chosenLocValue || l.name === chosenLocValue
      );
      const dbLocation = locObj?.dbName || locObj?.name || chosenLocValue;

      const { data } = await api.post('/sellers/login', {
        email: email.trim(),
        password,
        location: dbLocation,
        dbName: locObj?.dbName || dbLocation,
        locationId: locObj?._id || undefined
      }, {
        headers: { 'x-location': dbLocation }
      });

      localStorage.setItem('zudo_seller_token', data.token);
      localStorage.setItem('zudo_seller_user', JSON.stringify(data));
      const actualLocation = data.dbName ? data.dbName.replace('zudo-', '') : dbLocation;
      localStorage.setItem('zudo_seller_location', actualLocation);

      if (!data.isProfileComplete) {
        navigate('/complete-profile');
      } else {
        navigate('/');
      }
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message || 'Invalid email or password';
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px'
    }}>
      <div className="glass" style={{
        width: '100%',
        maxWidth: '450px',
        padding: '48px',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <img
            src="/logo.png"
            alt="Logo"
            style={{
              width: '80px',
              height: '80px',
              objectFit: 'contain',
              margin: '0 auto 24px',
              display: 'block'
            }}
          />
          <h1 style={{ fontSize: '32px', fontWeight: 800, marginBottom: '8px' }}>Seller Panel</h1>
          <p style={{ color: '#94a3b8' }}>Welcome back! Please login to your account.</p>
        </div>

        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            color: '#ef4444',
            padding: '12px',
            borderRadius: '12px',
            marginBottom: '24px',
            fontSize: '14px',
            textAlign: 'center'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ position: 'relative' }}>
            <Mail style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} size={20} />
            <input
              type="email"
              placeholder="Email Address"
              className="input-field"
              style={{ paddingLeft: '48px' }}
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
              }}
            />
          </div>
          <div style={{ position: 'relative' }}>
            <Lock style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} size={20} />
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              className="input-field"
              style={{ paddingLeft: '48px', paddingRight: '48px' }}
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{
                position: 'absolute',
                right: '16px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                padding: 0
              }}
            >
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>

          <div>
            <div style={{ position: 'relative' }}>
              <Store style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} size={20} />
              <select
                className="input-field"
                style={{ paddingLeft: '48px', appearance: 'none' }}
                required
                value={selectedLocation}
                onChange={(e) => {
                  setSelectedLocation(e.target.value);
                  setError('');
                }}
                disabled={resolvingLocations || locations.length === 0}
              >
                <option value="" disabled>
                  {resolvingLocations
                    ? 'Checking assigned location...'
                    : locations.length === 0
                      ? 'Enter email & password to load location'
                      : 'Select Location'}
                </option>
                {locations.map(loc => {
                  const val = loc.dbName || loc.name;
                  return (
                    <option key={loc._id} value={val}>
                      {loc.city} ({loc.dbName || loc.name})
                    </option>
                  );
                })}
              </select>
            </div>
            {locationResolved && !resolvingLocations && locations.length === 0 && email.trim() && password && (
              <p style={{ fontSize: '12px', color: '#f59e0b', marginTop: '6px', marginBottom: 0 }}>
                No assigned location found for this email and password.
              </p>
            )}
          </div>

          <button type="submit" className="btn-primary" style={{ marginTop: '12px', height: '50px' }} disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : 'Login to Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
