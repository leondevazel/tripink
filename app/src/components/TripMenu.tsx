import { Alert } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { MenuRow } from '@/components/MenuRow';
import { t } from '@/lib/words';

type Props = {
  onServer: boolean;
  save?: 'ready' | 'done';
  // 여행에서 뺀 사진 수
  hidden: number;
  hasPhotos: boolean;
  onSave: () => void;
  onOrder?: () => void;
  onRename: () => void;
  onRefresh: () => void;
  onShowHidden: () => void;
  onDelete: () => void;
  onClose: () => void;
};

export function TripMenu(props: Props) {
  const { onServer, save, hidden, hasPhotos, onSave, onOrder, onRename, onRefresh, onShowHidden, onDelete, onClose } = props;

  function confirmDelete() {
    Alert.alert(t.tripMenu.removeAsk, onServer ? t.tripMenu.removeSaved : t.tripMenu.removeLocal, [
      { text: t.cancel },
      { text: t.remove, style: 'destructive', onPress: onDelete },
    ]);
  }

  return (
    <BottomSheet onClose={onClose}>
      {save === 'ready' && <MenuRow label={t.save} hint={t.tripMenu.saveHint} onPress={onSave} />}
      {save === 'done' && <MenuRow label={t.saved} hint={t.tripMenu.savedHint} />}
      {onOrder && <MenuRow label={t.reorder} onPress={onOrder} />}
      <MenuRow label={t.rename} onPress={onRename} />
      {hasPhotos ? (
        <MenuRow label={t.tripMenu.refresh} onPress={onRefresh} />
      ) : (
        <MenuRow label={t.addPhotos} hint={t.tripMenu.addHint} onPress={onRefresh} />
      )}
      {hidden > 0 && <MenuRow label={t.tripMenu.restore(hidden)} onPress={onShowHidden} />}
      <MenuRow label={t.tripMenu.remove} danger onPress={confirmDelete} />
    </BottomSheet>
  );
}
