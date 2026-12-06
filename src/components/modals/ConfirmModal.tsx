import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';

type Props = {
  visible: boolean;
  title: string;
  content: string;
  confirmText?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
  isDestructive?: boolean;
  confirmColor?: string;
};

export default function ConfirmModal(props: Props) {
  if (!props.visible) return null;
  return <ConfirmModalContent {...props} />;
}

function ConfirmModalContent({
  title,
  content,
  confirmText = 'Confirmar',
  onConfirm,
  onClose,
  isDestructive = false,
  confirmColor,
}: Props) {
  const [countdown, setCountdown] = useState(2);
  const [loading, setLoading] = useState(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      isMountedRef.current = false;
      clearInterval(interval);
    };
  }, []);

  async function handleConfirm() {
    setLoading(true);
    try {
      await onConfirm();
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
      onClose();
    }
  }

  return (
    <Modal visible={true} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.content}>{content}</Text>

          {countdown > 0 && (
            <View style={styles.countdownWrapper}>
              <View style={styles.countdownCircle}>
                <Text style={styles.countdownText}>{countdown}</Text>
              </View>
              <Text style={styles.countdownLabel}>Aguarde para confirmar…</Text>
            </View>
          )}

          <View style={styles.buttons}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={loading}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.confirmBtn,
                isDestructive && styles.confirmBtnDestructive,
                confirmColor ? { backgroundColor: confirmColor } : undefined,
                (countdown > 0 || loading) && styles.confirmBtnDisabled,
              ]}
              onPress={handleConfirm}
              disabled={countdown > 0 || loading}
            >
              <Text style={styles.confirmText}>
                {loading ? 'Aguarde…' : confirmText}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    gap: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  content: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
  },
  countdownWrapper: {
    alignItems: 'center',
    gap: 6,
  },
  countdownCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#093a5d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#093a5d',
  },
  countdownLabel: {
    fontSize: 12,
    color: '#9ca3af',
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#192633',
    alignItems: 'center',
  },
  confirmBtnDestructive: {
    backgroundColor: '#dc2626',
  },
  confirmBtnDisabled: {
    opacity: 0.4,
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
});
