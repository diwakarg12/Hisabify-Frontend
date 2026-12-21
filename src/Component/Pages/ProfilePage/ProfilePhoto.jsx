import React, { useEffect, useRef, useState } from 'react';
import { FaCamera, FaUser } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { uploadImage } from '../../../api/upload';
import { cldThumb } from '../../../helpers/cloudinaryUrl';

// The photo is shrunk and uploaded straight to Cloudinary when picked (#7);
// only its URL is saved with the profile.
const ProfilePhoto = ({ profile, setUserData, editable, onUploadingChange }) => {
  const fileInputRef = useRef(null);
  const uploadRef = useRef(null);
  const [preview, setPreview] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => () => uploadRef.current?.abort(), []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    onUploadingChange?.(uploading);
  }, [uploading, onUploadingChange]);

  const handleAvatarClick = () => {
    // Only allow changing photo when in Edit mode
    if (!editable || uploading) return;
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const controller = new AbortController();
    uploadRef.current?.abort();
    uploadRef.current = controller;
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    try {
      const url = await uploadImage(file, 'avatar', { signal: controller.signal });
      if (uploadRef.current !== controller) return;
      setUserData((prev) => ({ ...prev, profile: url }));
    } catch (err) {
      if (uploadRef.current !== controller || err?.code === 'ABORTED') return;
      toast.error(err?.message || 'Upload failed, please try again');
      setPreview('');
    } finally {
      if (uploadRef.current === controller) {
        uploadRef.current = null;
        setUploading(false);
      }
    }
  };

  const shown = preview || cldThumb(profile, 256);

  return (
    <div className="relative w-[90px] h-[90px] sm:w-[110px] sm:h-[110px] mx-auto">
      <button
        type="button"
        onClick={handleAvatarClick}
        disabled={!editable || uploading}
        aria-label={editable ? 'Change profile photo' : 'Profile photo'}
        className={`w-full h-full rounded-full overflow-hidden border-[3px] border-[var(--brand)] shadow-[var(--shadow-3d)] bg-[var(--surface-2)] flex items-center justify-center transition-transform duration-200 disabled:cursor-default ${
          editable && !uploading ? 'cursor-pointer hover:scale-[1.03]' : ''
        }`}
      >
        {shown ? (
          <img src={shown} alt="Profile" className="w-full h-full object-cover" />
        ) : (
          <FaUser className="w-1/2 h-1/2 text-[var(--text-muted)]" aria-hidden="true" />
        )}
      </button>

      {uploading && (
        <div
          className="absolute inset-0 rounded-full bg-black/35 flex items-center justify-center"
          role="status"
          aria-label="Uploading photo"
        >
          <span className="w-7 h-7 rounded-full border-[3px] border-white/40 border-t-white animate-spin" />
        </div>
      )}

      {/* Camera button: only in edit mode */}
      {editable && (
        <button
          type="button"
          onClick={handleAvatarClick}
          disabled={uploading}
          title="Change profile photo"
          aria-label="Change profile photo"
          className="absolute bottom-0.5 right-0.5 w-8 h-8 rounded-full bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white shadow-md flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--brand)] disabled:opacity-60"
        >
          <FaCamera className="w-3.5 h-3.5" />
        </button>
      )}

      <input type="file" hidden accept="image/*" ref={fileInputRef} onChange={handleFileChange} />
    </div>
  );
};

export default ProfilePhoto;
