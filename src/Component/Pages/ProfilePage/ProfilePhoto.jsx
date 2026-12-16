import React, { useEffect, useRef, useState } from "react";
import { Avatar, Box, CircularProgress, IconButton, Tooltip } from "@mui/material";
import CameraAltIcon from "@mui/icons-material/CameraAlt";
import { toast } from "react-toastify";
import { uploadImage } from "../../../api/upload";
import { cldThumb } from "../../../helpers/cloudinaryUrl";

// The photo is shrunk and uploaded straight to Cloudinary when picked (#7);
// only its URL is saved with the profile.
const ProfilePhoto = ({ profile, setUserData, editable, onUploadingChange }) => {
  const fileInputRef = useRef(null);
  const uploadRef = useRef(null);
  const [preview, setPreview] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => () => uploadRef.current?.abort(), []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => { onUploadingChange?.(uploading); }, [uploading, onUploadingChange]);

  const handleAvatarClick = () => {
    // Only allow changing photo when in Edit mode
    if (!editable || uploading) return;
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const controller = new AbortController();
    uploadRef.current?.abort();
    uploadRef.current = controller;
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    try {
      const url = await uploadImage(file, "avatar", { signal: controller.signal });
      if (uploadRef.current !== controller) return;
      setUserData((prev) => ({ ...prev, profile: url }));
    } catch (err) {
      if (uploadRef.current !== controller || err?.code === "ABORTED") return;
      toast.error(err?.message || "Upload failed, please try again");
      setPreview("");
    } finally {
      if (uploadRef.current === controller) {
        uploadRef.current = null;
        setUploading(false);
      }
    }
  };

  const shown = preview || cldThumb(profile, 256);

  return (
    <Box
      sx={{
        position: "relative",
        width: { xs: 90, sm: 110 },
        height: { xs: 90, sm: 110 },
        mx: "auto",
      }}
    >
      <Avatar
        src={shown}
        alt="Profile"
        onClick={handleAvatarClick}
        sx={{
          width: "100%",
          height: "100%",
          cursor: editable ? "pointer" : "default",
          border: "3px solid var(--brand)",
          boxShadow: "var(--shadow-3d)",
          transition: "transform 0.2s ease-in-out",
          "&:hover": {
            transform: editable ? "scale(1.03)" : "none",
          },
        }}
      />

      {uploading && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "50%",
            bgcolor: "rgba(0,0,0,0.35)",
          }}
          aria-label="Uploading photo"
        >
          <CircularProgress size={28} sx={{ color: "#FFFFFF" }} />
        </Box>
      )}

      {/* Camera Overlay Icon - Enabled only when in Edit mode */}
      {editable && (
        <Tooltip title="Change profile photo">
          <IconButton
            onClick={handleAvatarClick}
            size="small"
            sx={{
              position: "absolute",
              bottom: 2,
              right: 2,
              bgcolor: "var(--brand)",
              color: "#FFFFFF",
              boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
              "&:hover": { bgcolor: "var(--brand-hover)" },
            }}
          >
            <CameraAltIcon style={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      )}

      <input
        type="file"
        hidden
        accept="image/*"
        ref={fileInputRef}
        onChange={handleFileChange}
      />
    </Box>
  );
};

export default ProfilePhoto;
