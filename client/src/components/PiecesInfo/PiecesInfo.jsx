import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { imageMap } from "../../utils/chessIcons";
import styles from "./PiecesInfo.module.scss";

const PIECES = [
  "pawn",
  "horse",
  "bishop",
  "rook",
  "ferz",
  "king",
  "firzan",
  "wazir",
  "man",
  "chariot",
  "alfil",
  "tank",
  "alibaba",
  "camel",
  "zebra",
  "lion",
  "rhino",
  "wildebeest",
  "giraffe",
  "rukh",
  "archbishop",
  "marshal",
  "amazon",
  "elephant",
  "advisor",
  "knight",
  "prince",
  "duke",
  "dinozavr",
  "checkers",
  "crown",
];

const PiecesInfo = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [selectedPiece, setSelectedPiece] = useState(null);
  const handleReturn = () => {
    navigate('/create-position');
  };
  return (
    <div className={styles.wrapper}>
      <h2>{t("pieces.pieces_info")}</h2>
      <div className={styles["pieces-block"]}>
        <div className={styles["pieces-panel"]}>
          {PIECES.map((pieceType) => {
            const piece = `white_${pieceType}`;
            const name = t(`pieces.${pieceType}`);
            const isSelected = selectedPiece === pieceType;
            return (
              <button
                key={piece}
                type="button"
                aria-label={name}
                aria-pressed={isSelected}
                className={`${styles["piece-button"]} ${
                  isSelected ? styles.selected : ""
                }`}
                onClick={() => setSelectedPiece(pieceType)}
              >
                <img
                  src={imageMap[piece]}
                  alt=""
                  draggable={false}
                  className={
                    pieceType === "pawn" ? styles.pawn : styles["other-piece"]
                  }
                />
              </button>
            );
          })}
        </div>
        <section
          className={styles["pieces-caption"]}
          aria-live="polite"
          aria-atomic="true"
        >
          {selectedPiece ? (
            <>
              <h3>{t(`pieces.${selectedPiece}`)}</h3>
              <p>{t(`pieces.descriptions.${selectedPiece}`)}</p>
            </>
          ) : (
            <p>{t("pieces.select_piece")}</p>
          )}
        </section>
      </div>
      <button onClick={handleReturn}>
        {t("pieces.return")}
      </button>
    </div>
  );
};

export default PiecesInfo;
