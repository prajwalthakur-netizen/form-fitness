import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";

export function BackupReminderDialog({
  open,
  onContinue,
  onCancel,
}) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      aria-labelledby="backup-reminder-title"
      aria-describedby="backup-reminder-desc"
      maxWidth="xs"
      fullWidth
      slotProps={{
        paper: {
          className: "mui-glass-dialog",
        },
      }}
    >
      <DialogTitle id="backup-reminder-title" sx={{ fontWeight: 700, pb: 1 }}>
        Backup reminder
      </DialogTitle>
      <DialogContent sx={{ pb: 2 }}>
        <Typography id="backup-reminder-desc" variant="body2" color="text.secondary">
          Please back up your workout data to keep it safe.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button
          variant="outlined"
          color="inherit"
          onClick={onCancel}
          sx={{ borderRadius: "999px", textTransform: "none", fontWeight: 600 }}
        >
          Cancel
        </Button>
        <Button
          variant="contained"
          color="primary"
          onClick={onContinue}
          sx={{ borderRadius: "999px", textTransform: "none", fontWeight: 700 }}
        >
          Continue
        </Button>
      </DialogActions>
    </Dialog>
  );
}
