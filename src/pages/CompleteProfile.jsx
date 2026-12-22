import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { uploadApi, IMAGE_BASE_URL } from '../utils/api';
import MapPicker from '../components/MapPicker';
import { Store, MapPin, Phone, Building2, Loader2, Save } from 'lucide-react';

const CompleteProfile = () => {
  const [formData, setFormData] = useState({
    storeName: '',
    billingAddress: '',
    phone: '',
    pickupLocation: {
      lat: 28.6139,
      lng: 77.2090,
      address: ''
    },
    storePic: '',
    gstDoc: '',
    panDoc: '',
    tradeLicenseDoc: '',
    rmcAmpcDoc: '',
    gstNumber: '',
    panNumber: '',
    foodLicenseDoc: '',
    branchName: '',
    accountHolderName: '',
    accountNumber: '',
    ifscCode: ''
  });
  const [uploading, setUploading] = useState({
    storePic: false,
    gstDoc: false,
    panDoc: false,
    tradeLicenseDoc: false,
    rmcAmpcDoc: false,
    foodLicenseDoc: false
  });
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // Use the API key found in AndroidManifest.xml
  const MAPS_API_KEY = 'AIzaSyDXn6KSA4exy08KiKicYZ53wCfs20__qWU';

  const handleLocationSelect = (coords) => {
    setFormData(prev => ({
      ...prev,
      billingAddress: coords.address || prev.billingAddress,
      pickupLocation: {
        ...prev.pickupLocation,
        lat: coords.lat,
        lng: coords.lng,
        address: coords.address || prev.pickupLocation.address
      }
    }));
  };

  const handleFileUpload = async (e, field) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(prev => ({ ...prev, [field]: true }));
    const uploadData = new FormData();
    uploadData.append('file', file);

    try {
      const { data } = await uploadApi.post('/upload', uploadData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      // Store the full URL to ensure it's accessible everywhere
      const fullUrl = `${IMAGE_BASE_URL}${data.url}`;
      setFormData(prev => ({ ...prev, [field]: fullUrl }));
    } catch (err) {
      console.error('Upload error:', err);
      alert('Failed to upload document');
    } finally {
      setUploading(prev => ({ ...prev, [field]: false }));
    }
  };

  const DocumentUpload = ({ label, field, value }) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8' }}>{label}</label>
      <div style={{
        position: 'relative',
        height: '120px',
        border: '2px dashed rgba(255,255,255,0.1)',
        borderRadius: '16px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: value ? 'rgba(34, 197, 94, 0.05)' : 'rgba(255,255,255,0.02)',
        cursor: 'pointer',
        transition: 'all 0.3s ease'
      }} onClick={() => document.getElementById(field).click()}>
        <input
          type="file"
          id={field}
          hidden
          onChange={(e) => handleFileUpload(e, field)}
          accept=".pdf,image/*"
        />
        {uploading[field] ? (
          <Loader2 className="animate-spin" size={24} color="#6366f1" />
        ) : value ? (
          <>
            <div style={{ color: '#22c55e', marginBottom: '8px' }}><Save size={24} /></div>
            <div style={{ fontSize: '12px', color: '#22c55e', fontWeight: 600 }}>Document Uploaded</div>
          </>
        ) : (
          <>
            <div style={{ color: '#6366f1', marginBottom: '8px' }}><Store size={24} /></div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>Click to upload (PDF or Image)</div>
          </>
        )}
      </div>
    </div>
  );

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validation for mandatory documents
    if (!formData.storePic) {
      alert('Please upload your Store Logo/Picture');
      return;
    }
    if (!formData.gstDoc) {
      alert('Please upload your GST Document');
      return;
    }
    if (!formData.panDoc) {
      alert('Please upload your Company PAN');
      return;
    }
    if (!formData.gstNumber) {
      alert('Please enter your GST Registration Number');
      return;
    }
    if (!formData.panNumber) {
      alert('Please enter your PAN Card Number');
      return;
    }
    if (!formData.branchName.trim()) {
      alert('Please enter your Bank Branch Name');
      return;
    }
    if (!formData.accountHolderName.trim()) {
      alert('Please enter the Account Holder Name');
      return;
    }
    if (!formData.accountNumber.trim()) {
      alert('Please enter your Bank Account Number');
      return;
    }
    if (!formData.ifscCode.trim()) {
      alert('Please enter your IFSC Code');
      return;
    }

    setLoading(true);
    try {
      const response = await api.put('/sellers/profile', formData);
      const updatedUser = response.data;
      const user = JSON.parse(localStorage.getItem('zudo_seller_user'));
      const newUser = { ...user, ...updatedUser, isProfileComplete: true };
      localStorage.setItem('zudo_seller_user', JSON.stringify(newUser));
      navigate('/');
    } catch (err) {
      console.error('Profile update error:', err.response?.data);
      alert(err.response?.data?.error || err.response?.data?.message || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '900px', margin: '40px auto', padding: '0 20px' }}>
      <div className="glass-card" style={{ padding: '40px', borderRadius: '32px' }}>
        <div style={{ marginBottom: '32px' }}>
          <h1 style={{ fontSize: '28px', fontWeight: 800, marginBottom: '8px' }}>Complete Your Seller Profile</h1>
          <p style={{ color: '#94a3b8' }}>Please provide your business details to start selling on Zudo.</p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Store size={16} /> Store/Seller Name
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="e.g. Trendy Collections"
                required
                value={formData.storeName}
                onChange={e => setFormData({ ...formData, storeName: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Phone size={16} /> Contact Phone Number
              </label>
              <input
                type="tel"
                className="input-field"
                placeholder="e.g. +91 9876543210"
                required
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Building2 size={16} /> Billing Address
            </label>
            <textarea
              className="input-field"
              style={{ minHeight: '100px', resize: 'vertical' }}
              placeholder="Enter your full billing address"
              required
              value={formData.billingAddress}
              onChange={e => setFormData({ ...formData, billingAddress: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MapPin size={16} /> Pickup Location (Select on Map)
            </label>
            <div style={{ position: 'relative' }}>
              <MapPicker
                apiKey={MAPS_API_KEY}
                onLocationSelect={handleLocationSelect}
                initialLocation={formData.pickupLocation}
              />
              <div style={{
                position: 'absolute',
                bottom: '16px',
                left: '16px',
                background: 'rgba(15, 23, 42, 0.8)',
                padding: '12px 16px',
                borderRadius: '12px',
                fontSize: '12px',
                backdropFilter: 'blur(4px)',
                border: '1px solid rgba(255,255,255,0.1)'
              }}>
                <div style={{ color: '#94a3b8', marginBottom: '4px' }}>Coordinates Selected:</div>
                <div style={{ fontWeight: 600 }}>{formData.pickupLocation.lat.toFixed(6)}, {formData.pickupLocation.lng.toFixed(6)}</div>
              </div>
            </div>
            <input
              type="text"
              className="input-field"
              placeholder="Specific pickup address/instructions"
              required
              value={formData.pickupLocation.address}
              onChange={e => setFormData({
                ...formData,
                pickupLocation: { ...formData.pickupLocation, address: e.target.value }
              })}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>Store Settings & Legal Documents</h3>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8' }}>GST Registration Number *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. 22AAAAA0000A1Z5"
                  required
                  value={formData.gstNumber}
                  onChange={e => setFormData({ ...formData, gstNumber: e.target.value.toUpperCase() })}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8' }}>PAN Card Number *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. ABCDE1234F"
                  required
                  value={formData.panNumber}
                  onChange={e => setFormData({ ...formData, panNumber: e.target.value.toUpperCase() })}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
              <DocumentUpload label="Store Logo/Picture *" field="storePic" value={formData.storePic} />
              <DocumentUpload label="GST Document *" field="gstDoc" value={formData.gstDoc} />
              <DocumentUpload label="Company PAN *" field="panDoc" value={formData.panDoc} />
              <DocumentUpload label="Trade Licence" field="tradeLicenseDoc" value={formData.tradeLicenseDoc} />
              <DocumentUpload label="RMC/AMPC Licence" field="rmcAmpcDoc" value={formData.rmcAmpcDoc} />
              <DocumentUpload label="Food Licence" field="foodLicenseDoc" value={formData.foodLicenseDoc} />
            </div>

            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', marginTop: '12px', marginBottom: '4px' }}>Bank Account Details</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8' }}>Branch Name *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. Koramangala Branch"
                  required
                  value={formData.branchName}
                  onChange={e => setFormData({ ...formData, branchName: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8' }}>Account Holder Name *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. Trendy Collections Pvt Ltd"
                  required
                  value={formData.accountHolderName}
                  onChange={e => setFormData({ ...formData, accountHolderName: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8' }}>Account No *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. 123456789012"
                  required
                  value={formData.accountNumber}
                  onChange={e => setFormData({ ...formData, accountNumber: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '14px', fontWeight: 600, color: '#94a3b8' }}>IFSC Code *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. SBIN0001234"
                  required
                  value={formData.ifscCode}
                  onChange={e => setFormData({ ...formData, ifscCode: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
            <button type="submit" className="btn-primary" style={{ padding: '16px 40px' }} disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : (
                <>
                  <Save size={20} />
                  <span>Save Profile & Continue</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CompleteProfile;
