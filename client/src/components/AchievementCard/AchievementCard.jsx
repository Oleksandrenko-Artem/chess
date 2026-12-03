import { useTranslation } from "react-i18next";
import styles from "./AchievementCard.module.scss";
import { IMAGE_SRC } from "../../constants";

const LEVELS = ["white", "bronze", "silver", "gold", "platinum"];
const ACHIEVEMENT_THRESHOLDS = {
  soldier: [1, 6, 14, 32],
  horse: [2, 10, 22, 45],
  bishop: [3, 12, 26, 68],
  rook: [5, 50, 100, 250],
  ferz: [5, 50, 100, 250],
  king: [1, 5, 10, 50],
  alfil: [3, 12, 26, 68],
  firzan: [3, 12, 26, 68],
  knight: [5, 50, 100, 250],
  prince: [3, 12, 26, 68],
  duke: [3, 12, 26, 68],
};

const AchievementCard = ({
  piece,
  level = 0,
  count = 0,
  onSelect,
  isUnlocked = false,
  isAllUnlocked = false,
}) => {
  const { t } = useTranslation();
  const normalizedLevel = Math.min(level, LEVELS.length - 1);
  const iconFolder =
    normalizedLevel === 0 ? IMAGE_SRC.SRC_PIECES : IMAGE_SRC.SRC_ACHIEVEMENTS;
  const iconName =
    normalizedLevel === 0
      ? `white_${piece}.png`
      : `${LEVELS[normalizedLevel]}_${piece}.png`;
  const nextThreshold = ACHIEVEMENT_THRESHOLDS[piece]?.[normalizedLevel];
  const progress = nextThreshold
    ? Math.min(100, (Math.max(0, count) / nextThreshold) * 100)
    : 100;
  const progressLabel = nextThreshold
    ? t("achievements_panel.progress_to_next", {
        count: Math.max(0, count),
        target: nextThreshold,
      })
    : t("achievements_panel.progress_complete");

  const renderStatus = () => {
    if (level === 0) {
      return `${t("achievements_panel.not_unlocked")}`;
    }

    if (isAllUnlocked) {
      return `${t("achievements_panel.all_unlocked")}`;
    }

    if (isUnlocked) {
      return `${t("achievements_panel.unlocked")}`;
    }

    return <button onClick={onSelect}>{t("achievements_panel.claim")}</button>;
  };

  return (
    <div className={styles.card}>
      <div className={styles["image-style"]}>
        <img
          src={`${iconFolder}/${iconName}`}
          alt={piece}
        />
        <div className={styles.progress}>
          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-label={progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div
              className={styles.progressFill}
              style={{ width: `${progress}%` }}
            />
          </div>
          <span>{nextThreshold ? `${count} / ${nextThreshold}` : "100%"}</span>
        </div>
        <h3>{t(`achievements_panel.${piece}`)}</h3>
      </div>
      <p>{count} {t("achievements_panel.checkmates")}</p>
      <div className={styles["level-div"]}>{renderStatus()}</div>
    </div>
  );
};

export default AchievementCard;
