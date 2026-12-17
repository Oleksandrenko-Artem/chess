import { PIECE_VALUES } from "../../constants";
import arbiter from "./../../arbiter/arbiter";
import { generatePositionHash } from "../../helpers";
import { getLastMove } from "../../helpers/getLastMove";

const PAWN_POSITION_TABLE = [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 25, 25, 10, 5, 5],
    [0, 0, 0, 20, 20, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -20, -20, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0]
];

const HORSE_POSITION_TABLE = [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 10, 15, 15, 10, 0, -30],
    [-30, 5, 15, 20, 20, 15, 5, -30],
    [-30, 0, 15, 20, 20, 15, 0, -30],
    [-30, 5, 10, 15, 15, 10, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50]
];

const BISHOP_POSITION_TABLE = [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-10, 5, 10, 10, 10, 10, 5, -10],
    [-10, 0, 10, 10, 10, 10, 0, -10],
    [-10, 10, 10, 10, 10, 10, 10, -10],
    [-10, 5, 0, 0, 0, 0, 5, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20]
];

const KING_POSITION_TABLE = [
    [20, 30, 10, 0, 0, 10, 30, 20],
    [20, 20, 0, 0, 0, 0, 20, 20],
    [-10, -20, -20, -20, -20, -20, -20, -10],
    [-20, -30, -30, -40, -40, -30, -30, -20],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30]
];

const MAX_QUIESCENCE_MOVES = 20;
const MAX_QUIESCENCE_DEPTH = 12;
const STALEMATE_WIN_VARIANTS = new Set([
    "shatranj",
    "shatranj960",
    "shatranj_modern",
    "checkers_v2",
    "new_chess",
    "new_chess960",
]);
const transpositionTable = new Map();

if (transpositionTable.size > 300000)
    transpositionTable.clear();

const getTableKey = (
    position,
    prevPosition,
    depth,
    isMaximizing,
    castleDirection,
    gameVariant,
    qDepth = 0,
) => {
    const playerColor = isMaximizing ? "white" : "black";
    const positionHash = generatePositionHash(position, playerColor, castleDirection);
    const previousPositionHash = prevPosition
        ? generatePositionHash(prevPosition, playerColor, castleDirection)
        : "";
    return `${positionHash}|${previousPositionHash}|${depth}|${qDepth}|${isMaximizing}|${gameVariant || ""}`;
};

const getMovePriority = (position, move) => {
    const piece = position[move.rank]?.[move.file];
    const target = position[move.targetRank]?.[move.targetFile];
    const pieceType = piece ? piece.replace(/^(white|black)_/, "") : "";
    const targetType = target ? target.replace(/^(white|black)_/, "") : "";
    const attackerValue = PIECE_VALUES[pieceType] || 0;
    const targetValue = PIECE_VALUES[targetType] || 0;
    return (targetValue > 0 ? 1000 + targetValue : 0) - attackerValue;
};

const evaluatePosition = (position, gameVariant = "") => {
    let totalScore = 0;

    const boardSize = position?.length || 8;
    const centerStart = Math.floor((boardSize - 2) / 2);
    const centerEnd = Math.ceil((boardSize + 2) / 2) - 1;

    const isShatranj = gameVariant && gameVariant.toLowerCase().includes("shatranj");

    let totalPieces = 0;
    let whiteKingPos = null;
    let blackKingPos = null;
    let whiteBacklinePieces = 0;
    let blackBacklinePieces = 0;
    let whiteAttacks = 0;
    let blackAttacks = 0;

    for (let r = 0; r < boardSize; r++) {
        const row = position[r];
        for (let f = 0; f < boardSize; f++) {
            const p = row[f];
            if (!p) continue;
            totalPieces++;
            if (p === "white_king") whiteKingPos = { r, f };
            else if (p === "black_king") blackKingPos = { r, f };

            if (r === 7 && p.startsWith("white") && (p.includes("horse") || p.includes("alfil"))) whiteBacklinePieces++;
            if (r === 0 && p.startsWith("black") && (p.includes("horse") || p.includes("alfil"))) blackBacklinePieces++;
        }
    }

    const isEndgame = totalPieces <= 6;
    const isOpening = totalPieces >= 24;
    const isMiddlegame = totalPieces > 6 && totalPieces < 24;

    for (let r = 0; r < boardSize; r++) {
        const row = position[r];
        for (let f = 0; f < boardSize; f++) {
            const p = row[f];
            if (!p) continue;

            const isWhite = p.startsWith("white");
            const type = p.replace(/^(white|black)_/, "");

            let value = PIECE_VALUES[type] || 0;
            const isCenter = r >= centerStart && r <= centerEnd && f >= centerStart && f <= centerEnd;

            if (type === "pawn" && boardSize === 8) {
                const row_idx = isWhite ? 7 - r : r;
                value += isWhite ? PAWN_POSITION_TABLE[row_idx][f] : PAWN_POSITION_TABLE[row_idx][f];
            }
            if ((type === "horse") && boardSize === 8) {
                const row_idx = isWhite ? 7 - r : r;
                value += isWhite ? HORSE_POSITION_TABLE[row_idx][f] : HORSE_POSITION_TABLE[row_idx][f];
            }
            if ((type === "bishop") && boardSize === 8) {
                const row_idx = isWhite ? 7 - r : r;
                value += isWhite ? BISHOP_POSITION_TABLE[row_idx][f] : BISHOP_POSITION_TABLE[row_idx][f];
            }

            if (isShatranj) {
                if (isOpening || isMiddlegame) {
                    if (type === "horse") value += 8;
                    if (type === "alfil") value += 8;
                    if (type === "firzan") value += 4;
                }
            } else {
                if (isEndgame) {
                    if (type === "rook") value += 10;
                    if (type === "ferz") value += 10;
                }
            }

            if (isShatranj && isOpening) {

                if (type === "horse") {
                    if (isWhite && r === 7) value -= 25;
                    if (!isWhite && r === 0) value -= 25;
                }

                if (type === "alfil") {
                    if (isWhite && r === 7) value -= 15;
                    if (!isWhite && r === 0) value -= 15;
                }

                if (type === "firzan") {
                    if (isWhite && r === 7 && f === 3)
                        value -= 10;

                    if (!isWhite && r === 0 && f === 3)
                        value -= 10;
                }
            }

            if (isOpening) {
                if (type === "rook") {
                    if (isWhite && r !== 7) value -= 60;
                    if (!isWhite && r !== 0) value -= 60;
                }

                if (isShatranj) {
                    if (type === "soldier") {
                        let advanceBonus = isWhite ? (boardSize - 1 - r) * 12 : r * 12;
                        if (f >= centerStart - 1 && f <= centerEnd + 1) {
                            advanceBonus += isWhite ? (boardSize - 1 - r) * 15 : r * 15;
                        }

                        value += advanceBonus;
                    }
                    if ((type === "alfil" || type === "horse") && isCenter) {
                        value += 12;
                    }
                } else {
                    if (type === "pawn" && (f === 3 || f === 4)) {
                        value += isWhite ? (boardSize - 1 - r) * 20 : r * 20;
                    }
                    if (type === "ferz") {
                        if (isCenter) value -= 15;
                        if (isWhite && (r !== 7 || f !== 3)) value -= 60;
                        if (!isWhite && (r !== 0 || f !== 3)) value -= 60;
                    }
                    if (type === "horse" || type === "bishop") {
                        if (isWhite && r === 7) value -= 30;
                        if (!isWhite && r === 0) value -= 30;
                    }
                    if (type === "bishop" || type === "knight") {
                        if (isWhite && r === 5 && (f === 3 || f === 4) && position[f] === "white_pawn") value -= 45;
                        if (!isWhite && r === 2 && (f === 3 || f === 4) && position[f] === "black_pawn") value -= 45;
                    }
                }
            }

            if (!isOpening && (type === "pawn" || type === "soldier")) {
                const pawnBonus = isWhite ? (boardSize - 1 - r) * 25 : r * 25;
                value += pawnBonus;
            }

            if (type !== "king" && isCenter) {
                value += 15;
            }

            if (type === "king" || type === "imperator") {
                if (isEndgame) {
                    if (isCenter) value += 45;
                } else {
                    if (f <= 1 || f >= boardSize - 2) value += 45;
                }
            }

            if (type === "alfil") {
                value += 40;
            }

            totalScore += isWhite ? value : -value;
        }
    }

    if (isEndgame && whiteKingPos && blackKingPos) {
        const distance = Math.abs(whiteKingPos.r - blackKingPos.r) + Math.abs(whiteKingPos.f - blackKingPos.f);
        if (totalScore > 150) totalScore += (14 - distance) * 20;
        else if (totalScore < -150) totalScore -= (14 - distance) * 20;
    }

    if (arbiter.isKingInCheck({ position, playerColor: "white" })) totalScore -= 30;
    if (arbiter.isKingInCheck({ position, playerColor: "black" })) totalScore += 30;

    return totalScore;
};

const getCheckerCaptureInfo = (position, move) => {
    const piece = position[move.rank]?.[move.file];
    if (!piece || (!piece.endsWith("checkers") && !piece.endsWith("crown"))) {
        return null;
    }

    const stepRank = move.targetRank > move.rank ? 1 : move.targetRank < move.rank ? -1 : 0;
    const stepFile = move.targetFile > move.file ? 1 : move.targetFile < move.file ? -1 : 0;

    if (stepRank === 0 || stepFile === 0 || Math.abs(move.targetRank - move.rank) !== Math.abs(move.targetFile - move.file)) {
        return null;
    }

    let currentRank = move.rank + stepRank;
    let currentFile = move.file + stepFile;

    while (currentRank !== move.targetRank || currentFile !== move.targetFile) {
        const square = position[currentRank]?.[currentFile];
        if (square && square !== "") {
            return { captureRank: currentRank, captureFile: currentFile };
        }
        currentRank += stepRank;
        currentFile += stepFile;
    }

    return null;
};

const makeMoveOnBoard = (position, move) => {
    const piece = position[move.rank][move.file];
    const captured = position[move.targetRank][move.targetFile];
    const captureInfo =
        getCheckerCaptureInfo(position, move) ||
        (move.isEnPassant
            ? { captureRank: move.rank, captureFile: move.targetFile }
            : null);
    position[move.targetRank][move.targetFile] = piece;
    position[move.rank][move.file] = "";

    let removedPiece = null;
    let captureRank = null;
    let captureFile = null;
    if (captureInfo) {
        captureRank = captureInfo.captureRank;
        captureFile = captureInfo.captureFile;
        removedPiece = position[captureRank][captureFile];
        position[captureRank][captureFile] = "";
    }

    return { captured, removedPiece, captureRank, captureFile };
};

const unmakeMoveOnBoard = (position, move, piece, moveState) => {
    position[move.rank][move.file] = piece;
    position[move.targetRank][move.targetFile] = moveState.captured;

    if (moveState.captureRank !== null && moveState.captureFile !== null) {
        position[moveState.captureRank][moveState.captureFile] = moveState.removedPiece;
    }
};

const isMoveLegal = (position, move, playerColor) => {
    const piece = position[move.rank][move.file];
    if (!piece) return false;

    return arbiter.isMoveLegal({
        position,
        piece,
        fromRank: move.rank,
        fromFile: move.file,
        toRank: move.targetRank,
        toFile: move.targetFile,
        playerColor,
    });
};

const isCaptureMove = (position, move) => {
    if (getCheckerCaptureInfo(position, move)) {
        return true;
    }
    return move.isEnPassant || position[move.targetRank][move.targetFile] !== "";
};

const sortMovesByCapture = (position, moves) => {
    return moves.slice().sort((a, b) => {
        const targetA = position[a.targetRank][a.targetFile];
        const targetB = position[b.targetRank][b.targetFile];
        const typeA = targetA ? targetA.replace(/^(white|black)_/, "") : null;
        const typeB = targetB ? targetB.replace(/^(white|black)_/, "") : null;
        const valA = typeA ? (PIECE_VALUES[typeA] || 0) : 0;
        const valB = typeB ? (PIECE_VALUES[typeB] || 0) : 0;
        const attackerA = PIECE_VALUES[position[a.rank][a.file].replace(/^(white|black)_/, "")] || 0;
        const attackerB = PIECE_VALUES[position[b.rank][b.file].replace(/^(white|black)_/, "")] || 0;
        return (valB - attackerB) - (valA - attackerA);
    });
};

const getCaptureMoves = (position, moves) => {
    return moves.filter((move) => isCaptureMove(position, move));
};

const quiescence = (
    position,
    isMaximizing,
    alpha,
    beta,
    castleDirection,
    prevPosition,
    gameVariant,
    qDepth = 0,
    searchOptions = null,
) => {
    const playerColor = isMaximizing ? "white" : "black";
    const tableKey = getTableKey(
        position,
        prevPosition,
        0,
        isMaximizing,
        castleDirection,
        gameVariant,
        qDepth,
    );
    const cached = transpositionTable.get(tableKey);
    if (cached?.bound === "exact") {
        return cached.score;
    }

    const standPat = evaluatePosition(position, gameVariant);
    const inCheck = arbiter.isKingInCheck({
        position,
        playerColor,
        gameVariant,
    });
    const legalMoves = arbiter.getBoardValidMoves({
        position,
        playerColor,
        castleDirection,
        prevPosition,
        gameVariant,
    });
    const tableDepth = searchOptions?.quiescenceDepth ?? 5;

    if (legalMoves.length === 0) {
        if (!inCheck && !STALEMATE_WIN_VARIANTS.has(gameVariant)) {
            transpositionTable.set(tableKey, { score: 0, bound: "exact" });
            return 0;
        }
        const mateScore = isMaximizing
            ? -1000000 + qDepth
            : 1000000 - qDepth;
        transpositionTable.set(tableKey, { score: mateScore, bound: "exact" });
        return mateScore;
    }

    if (!inCheck && qDepth >= tableDepth) {
        transpositionTable.set(tableKey, { score: standPat, bound: "exact" });
        return standPat;
    }

    const alphaOriginal = alpha;
    const betaOriginal = beta;
    if (!inCheck && isMaximizing) {
        if (standPat >= beta) return standPat;
        if (alpha < standPat) alpha = standPat;
    } else if (!inCheck) {
        if (standPat <= alpha) return standPat;
        if (beta > standPat) beta = standPat;
    }

    const tacticalMoves = inCheck
        ? legalMoves
        : getCaptureMoves(position, legalMoves);
    const orderedMoves = sortMovesByCapture(position, tacticalMoves);
    const maxMoves = searchOptions?.quiescenceMoves ?? MAX_QUIESCENCE_MOVES;
    const searchMoves = inCheck
        ? orderedMoves
        : orderedMoves.slice(0, maxMoves);

    if (searchMoves.length === 0) {
        transpositionTable.set(tableKey, { score: standPat, bound: "exact" });
        return standPat;
    }

    const reachedHardLimit = qDepth >= MAX_QUIESCENCE_DEPTH;
    if (isMaximizing) {
        let maxEval = inCheck ? -Infinity : standPat;
        for (const move of searchMoves) {
            const piece = position[move.rank][move.file];
            const previousPosition = position.map((row) => [...row]);
            const moveState = makeMoveOnBoard(position, move);
            const evalScore = reachedHardLimit
                ? evaluatePosition(position, gameVariant)
                : quiescence(
                    position,
                    false,
                    alpha,
                    beta,
                    castleDirection,
                    previousPosition,
                    gameVariant,
                    qDepth + 1,
                    searchOptions,
                );
            unmakeMoveOnBoard(position, move, piece, moveState);

            maxEval = Math.max(maxEval, evalScore);
            alpha = Math.max(alpha, evalScore);
            if (beta <= alpha) break;
        }
        if (maxEval > alphaOriginal && maxEval < betaOriginal) {
            transpositionTable.set(tableKey, { score: maxEval, bound: "exact" });
        }
        return maxEval;
    }

    let minEval = inCheck ? Infinity : standPat;
    for (const move of searchMoves) {
        const piece = position[move.rank][move.file];
        const previousPosition = position.map((row) => [...row]);
        const moveState = makeMoveOnBoard(position, move);
        const evalScore = reachedHardLimit
            ? evaluatePosition(position, gameVariant)
            : quiescence(
                position,
                true,
                alpha,
                beta,
                castleDirection,
                previousPosition,
                gameVariant,
                qDepth + 1,
                searchOptions,
            );
        unmakeMoveOnBoard(position, move, piece, moveState);

        minEval = Math.min(minEval, evalScore);
        beta = Math.min(beta, evalScore);
        if (beta <= alpha) break;
    }
    if (minEval > alphaOriginal && minEval < betaOriginal) {
        transpositionTable.set(tableKey, { score: minEval, bound: "exact" });
    }
    return minEval;
};

const minimax = (
    position,
    depth,
    isMaximizing,
    alpha,
    beta,
    castleDirection,
    prevPosition,
    gameVariant,
    searchOptions = null,
) => {
    if (depth === 0) {
        return quiescence(
            position,
            isMaximizing,
            alpha,
            beta,
            castleDirection,
            prevPosition,
            gameVariant,
            0,
            searchOptions,
        );
    }

    const playerColor = isMaximizing ? "white" : "black";
    const tableKey = getTableKey(
        position,
        prevPosition,
        depth,
        isMaximizing,
        castleDirection,
        gameVariant,
    );
    const cached = transpositionTable.get(tableKey);
    if (cached?.bound === "exact") {
        return cached.score;
    }

    const moves = arbiter.getBoardValidMoves({
        position,
        playerColor,
        castleDirection,
        prevPosition,
        gameVariant,
    });

    if (moves.length === 0) {
        if (
            arbiter.isKingInCheck({ position, playerColor, gameVariant }) ||
            STALEMATE_WIN_VARIANTS.has(gameVariant)
        ) {
            const result = isMaximizing ? -1000000 + (4 - depth) : 1000000 - (4 - depth);
            transpositionTable.set(tableKey, { score: result, bound: "exact" });
            return result;
        }
        transpositionTable.set(tableKey, { score: 0, bound: "exact" });
        return 0;
    }

    const alphaOriginal = alpha;
    const betaOriginal = beta;
    const captureMoves = moves.filter((move) => isCaptureMove(position, move));
    const quietMoves = moves.filter((move) => !isCaptureMove(position, move));
    const orderedMoves = [...captureMoves, ...quietMoves]
        .slice()
        .sort((a, b) => getMovePriority(position, b) - getMovePriority(position, a));
    const inCheck = arbiter.isKingInCheck({
        position,
        playerColor,
        gameVariant,
    });
    const searchMoves = searchOptions?.maxMoves && !inCheck
        ? orderedMoves.slice(0, searchOptions.maxMoves)
        : orderedMoves;

    if (isMaximizing) {
        let maxEval = -Infinity;
        for (const move of searchMoves) {
            const piece = position[move.rank][move.file];
            const previousPosition = position.map((row) => [...row]);
            const captured = makeMoveOnBoard(position, move);
            const evalScore = minimax(
                position,
                depth - 1,
                false,
                alpha,
                beta,
                castleDirection,
                previousPosition,
                gameVariant,
                searchOptions,
            );
            unmakeMoveOnBoard(position, move, piece, captured);

            maxEval = Math.max(maxEval, evalScore);
            alpha = Math.max(alpha, evalScore);
            if (beta <= alpha) break;
        }
        if (maxEval > alphaOriginal && maxEval < betaOriginal) {
            transpositionTable.set(tableKey, { score: maxEval, bound: "exact" });
        }
        return maxEval;
    } else {
        let minEval = Infinity;
        for (const move of searchMoves) {
            const piece = position[move.rank][move.file];
            const previousPosition = position.map((row) => [...row]);
            const captured = makeMoveOnBoard(position, move);
            const evalScore = minimax(
                position,
                depth - 1,
                true,
                alpha,
                beta,
                castleDirection,
                previousPosition,
                gameVariant,
                searchOptions,
            );
            unmakeMoveOnBoard(position, move, piece, captured);

            minEval = Math.min(minEval, evalScore);
            beta = Math.min(beta, evalScore);
            if (beta <= alpha) break;
        }
        if (minEval > alphaOriginal && minEval < betaOriginal) {
            transpositionTable.set(tableKey, { score: minEval, bound: "exact" });
        }
        return minEval;
    }
};

const getPlayerColor = (move, previousPosition, lastMove) => {
    if (move?.color === "white" || move?.color === "black") return move.color;

    const piece = previousPosition?.[lastMove?.fromRank]?.[lastMove?.fromFile];
    const color = piece?.split("_")[0];
    return color === "white" || color === "black" ? color : null;
};

const getMaterialBalance = (position, playerColor) => {
    let balance = 0;

    for (const row of position || []) {
        for (const piece of row) {
            if (!piece) continue;

            const pieceColor = piece.split("_")[0];
            const pieceType = piece.replace(/^(white|black)_/, "");
            if (pieceType === "king" || pieceType === "imperator") continue;

            const value = PIECE_VALUES[pieceType] || 0;
            balance += pieceColor === playerColor ? value : -value;
        }
    }

    return balance;
};

const hasKingAndQueenFork = (position, playerColor, move = null) => {
    const opponentColor = playerColor === "white" ? "black" : "white";

    const squaresToCheck = move
        ? [[move.targetRank, move.targetFile]]
        : position.flatMap((row, rank) =>
            row.map((piece, file) =>
                piece?.startsWith(playerColor) ? [rank, file] : null,
            ).filter(Boolean),
        );

    for (const [rank, file] of squaresToCheck) {
        const piece = position[rank]?.[file];
        if (!piece?.startsWith(playerColor)) continue;

        const attackedTargets = arbiter
            .getAttackSquares({ position, piece, rank, file })
            .filter(([targetRank, targetFile]) =>
                position[targetRank]?.[targetFile]?.startsWith(opponentColor),
            )
            .map(([targetRank, targetFile]) =>
                position[targetRank][targetFile].replace(/^(white|black)_/, ""),
            );

        const attacksKing = attackedTargets.some((type) =>
            type === "king" || type === "imperator",
        );
        const attacksQueen = attackedTargets.some((type) =>
            PIECE_VALUES[type] >= 800,
        );

        if (attacksKing && attacksQueen) return true;
    }

    return false;
};

const isSacrificedPiece = (position, move, playerColor, castleDirection, gameVariant = "chess") => {
    const piece = position[move.rank]?.[move.file];
    const pieceType = piece?.replace(/^(white|black)_/, "");
    if (!pieceType || pieceType === "pawn" || pieceType === "soldier") {
        return false;
    }

    const pieceValue = PIECE_VALUES[pieceType] || 0;
    if (pieceValue < 100) return false;

    const moveState = makeMoveOnBoard(position, move);
    const capturedPieceType = moveState.captured
        ?.replace(/^(white|black)_/, "");
    const capturedValue = PIECE_VALUES[capturedPieceType] || 0;
    if (pieceValue - capturedValue < 100) {
        unmakeMoveOnBoard(position, move, piece, moveState);
        return false;
    }
    const opponentColor = playerColor === "white" ? "black" : "white";
    const opponentMoves = arbiter.getBoardValidMoves({
        position,
        playerColor: opponentColor,
        castleDirection,
        prevPosition: position,
        gameVariant,
    });
    const canBeCaptured = opponentMoves.some(
        (opponentMove) =>
            opponentMove.targetRank === move.targetRank &&
            opponentMove.targetFile === move.targetFile &&
            isCaptureMove(position, opponentMove) &&
            isMoveLegal(position, opponentMove, opponentColor),
    );
    unmakeMoveOnBoard(position, move, piece, moveState);

    return canBeCaptured && pieceValue > capturedValue;
};

const getSacrificeContext = ({
    position,
    nextPosition,
    move,
    playerTurn,
    castleDirection,
    gameVariant,
    previousAdvantage,
    playerAdvantage,
}) => {
    if (!move || !nextPosition) return null;

    const opponentColor = playerTurn === "white" ? "black" : "white";
    const isCheck =
        arbiter.isKingInCheck({
            position: nextPosition,
            playerColor: opponentColor,
            gameVariant,
        });
    const opponentMoves = arbiter.getBoardValidMoves({
        position: nextPosition,
        prevPosition: position,
        playerColor: opponentColor,
        castleDirection,
        gameVariant,
    });
    const isStalemate = !isCheck && opponentMoves.length === 0;
    const fork = hasKingAndQueenFork(
        nextPosition,
        playerTurn,
        move,
    );
    const evaluationImproved =
        playerAdvantage - previousAdvantage >= 100;

    return {
        isCheck,
        isStalemate,
        fork,
        evaluationImproved,
    };
};

const getBestOpponentMove = ({
    position,
    prevPosition,
    playerTurn,
    castleDirection,
    gameVariant,
    depth,
}) => {
    const opponentTurn = playerTurn === "white" ? "black" : "white";
    const legalMoves = arbiter.getBoardValidMoves({
        position,
        prevPosition,
        playerColor: opponentTurn,
        castleDirection,
        gameVariant,
    });
    const isNextMaximizing = opponentTurn === "black";
    const searchOptions =
        depth > 2
            ? {
                maxMoves: 4,
                quiescenceDepth: 2,
                quiescenceMoves: 4,
            }
            : null;
    let bestMove = null;
    let bestScore = opponentTurn === "white" ? -Infinity : Infinity;

    for (const move of legalMoves) {
        const piece = position[move.rank][move.file];
        const previousPosition = position.map((row) => [...row]);
        const moveState = makeMoveOnBoard(position, move);
        const score = minimax(
            position,
            depth - 1,
            isNextMaximizing,
            -Infinity,
            Infinity,
            castleDirection,
            previousPosition,
            gameVariant,
            searchOptions,
        );
        unmakeMoveOnBoard(position, move, piece, moveState);

        if (
            (opponentTurn === "white" && score > bestScore) ||
            (opponentTurn === "black" && score < bestScore)
        ) {
            bestMove = {
                fromRank: move.rank,
                fromFile: move.file,
                toRank: move.targetRank,
                toFile: move.targetFile,
            };
            bestScore = score;
        }
    }

    return bestMove;
};

const getMoveAnalysis = ({
    position,
    prevPosition,
    playerTurn,
    castleDirection,
    nextCastleDirection,
    gameVariant,
    depth,
    lastMove,
    nextPosition,
}) => {
    if (!lastMove) return null;

    const legalMoves = arbiter.getBoardValidMoves({
        position,
        prevPosition,
        playerColor: playerTurn,
        castleDirection,
        gameVariant,
    });

    const scoredMoves = [];
    const isNextMaximizing = playerTurn === "black";
    const searchOptions =
        depth > 2
            ? {
                maxMoves: 4,
                quiescenceDepth: 2,
                quiescenceMoves: 4,
            }
            : null;
    const orderedMoves = legalMoves
        .slice()
        .sort(
            (a, b) =>
                getMovePriority(position, b) - getMovePriority(position, a),
        );
    const candidateMoves = orderedMoves;
    const matchesPositionTransition = (move) => {
        if (!nextPosition) return true;

        const piece = position[move.rank]?.[move.file];
        const nextPiece = nextPosition[move.targetRank]?.[move.targetFile];

        return (
            piece?.startsWith(playerTurn) &&
            nextPosition[move.rank]?.[move.file] !== piece &&
            nextPiece?.startsWith(playerTurn) &&
            position[move.targetRank]?.[move.targetFile] !== nextPiece
        );
    };
    const playedMove = legalMoves.find(
        (move) =>
            move.rank === lastMove.fromRank &&
            move.file === lastMove.fromFile &&
            move.targetRank === lastMove.toRank &&
            move.targetFile === lastMove.toFile &&
            matchesPositionTransition(move),
    ) || legalMoves.find(matchesPositionTransition);
    if (playedMove && !candidateMoves.includes(playedMove)) {
        candidateMoves.push(playedMove);
    }

    for (const move of candidateMoves) {
        const piece = position[move.rank][move.file];
        const previousPosition = position.map((row) => [...row]);
        const moveState = makeMoveOnBoard(position, move);
        const score = minimax(
            position,
            depth - 1,
            isNextMaximizing,
            -Infinity,
            Infinity,
            castleDirection,
            previousPosition,
            gameVariant,
            searchOptions,
        );
        unmakeMoveOnBoard(position, move, piece, moveState);
        scoredMoves.push({ move, score });
    }

    const orderedScores = scoredMoves.sort((a, b) =>
        playerTurn === "white" ? b.score - a.score : a.score - b.score,
    );
    const bestScore = orderedScores[0]?.score;
    const secondBestScore = orderedScores[1]?.score;
    const playedResult = scoredMoves.find(({ move }) => move === playedMove);
    if (!playedResult || !Number.isFinite(bestScore)) return null;

    const moveLoss = Math.max(
        0,
        playerTurn === "white"
            ? bestScore - playedResult.score
            : playedResult.score - bestScore,
    );
    const playerAdvantage =
        playerTurn === "white" ? playedResult.score : -playedResult.score;
    const bestPlayerScore =
        playerTurn === "white" ? bestScore : -bestScore;
    const secondBestPlayerScore = Number.isFinite(secondBestScore)
        ? playerTurn === "white"
            ? secondBestScore
            : -secondBestScore
        : -Infinity;
    const bestMoveGap = Number.isFinite(secondBestScore)
        ? playerTurn === "white"
            ? bestScore - secondBestScore
            : secondBestScore - bestScore
        : Infinity;
    const forcedMove = legalMoves.length === 1;
    const uniqueBest =
        !forcedMove &&
        moveLoss <= 10 &&
        bestMoveGap >= 500 &&
        bestPlayerScore >= 0 &&
        secondBestPlayerScore <= -300;
    const previousAdvantage =
        playerTurn === "white"
            ? evaluatePosition(position, gameVariant)
            : -evaluatePosition(position, gameVariant);
    const sacrificedPiece = isSacrificedPiece(
        position,
        playedResult.move,
        playerTurn,
        castleDirection,
        gameVariant,
    );
    const materialBefore = getMaterialBalance(position, playerTurn);
    const materialAfter = nextPosition
        ? getMaterialBalance(nextPosition, playerTurn)
        : materialBefore;
    const evaluationImproved =
        playerAdvantage - previousAdvantage >= 100;
    const movedPiece =
        position[playedResult.move.rank]?.[playedResult.move.file]
            ?.replace(/^(white|black)_/, "") || "";
    const movedPieceValue = PIECE_VALUES[movedPiece] || 0;
    const materialLoss = materialBefore - materialAfter;
    const sacrificeContext = getSacrificeContext({
        position,
        nextPosition,
        move: playedResult.move,
        playerTurn,
        castleDirection,
        gameVariant,
        previousAdvantage,
        playerAdvantage,
    });
    const isTacticalCompensation =
        Boolean(sacrificeContext) &&
        (sacrificeContext.isCheck ||
            sacrificeContext.fork ||
            sacrificeContext.isStalemate ||
            sacrificeContext.evaluationImproved);
    const universalSacrifice =
        sacrificedPiece ||
        (movedPieceValue >= 300 &&
            materialLoss >= 100 &&
            isTacticalCompensation);
    const isSacrifice =
        universalSacrifice &&
        isTacticalCompensation &&
        moveLoss <= 300;
    const opponentMove =
        moveLoss > 100 && nextPosition
            ? getBestOpponentMove({
                position: nextPosition.map((row) => [...row]),
                prevPosition: position,
                playerTurn,
                castleDirection: nextCastleDirection || castleDirection,
                gameVariant,
                depth,
            })
            : null;

    return {
        moveLoss,
        evaluationChange: playerAdvantage - previousAdvantage,
        bestMove: {
            fromRank: orderedScores[0].move.rank,
            fromFile: orderedScores[0].move.file,
            toRank: orderedScores[0].move.targetRank,
            toFile: orderedScores[0].move.targetFile,
        },
        opponentMove,
        uniqueBest,
        forcedMove,
        isSacrifice,
        playerAdvantage,
        sacrificeValue: isSacrifice ? movedPieceValue : 0,
        missedChance:
            moveLoss >= 300 &&
            bestPlayerScore >= 500 &&
            playerAdvantage <= 0,
    };
};

self.onmessage = async (e) => {
    transpositionTable.clear();

    if (e.data.type === "analyze-game") {
        const {
            positions,
            moves,
            lastMoves,
            castleDirections,
            castleDirection,
            gameVariant,
            depth = 2,
        } = e.data;
        const results = [];

        for (let index = 0; index < moves.length; index += 1) {
            const previousPosition = positions[index];
            const lastMove =
                lastMoves?.[index + 1] ||
                getLastMove(
                    previousPosition,
                    positions[index + 1],
                    moves[index]?.color,
                );
            const playerTurn = getPlayerColor(
                moves[index],
                previousPosition,
                lastMove,
            );
            transpositionTable.clear();
            const moveAnalysis = playerTurn && previousPosition
                ? getMoveAnalysis({
                    position: previousPosition.map((row) => [...row]),
                    prevPosition: positions[index - 1] || null,
                    playerTurn,
                    castleDirection:
                        castleDirections?.[index] || castleDirection,
                    nextCastleDirection:
                        castleDirections?.[index + 1] ||
                        castleDirections?.[index] ||
                        castleDirection,
                    gameVariant,
                    depth,
                    lastMove,
                    nextPosition: positions[index + 1],
                })
                : null;

            results.push({ index, ...moveAnalysis });
            self.postMessage({
                type: "analysis-progress",
                completed: index + 1,
                total: moves.length,
                result: results[index],
            });
            await new Promise((resolve) => setTimeout(resolve, 0));
        }

        self.postMessage({ type: "analysis-result", results });
        return;
    }

    const { currentPosition, prevPosition, playerTurn, castleDirection, depth, gameVariant } = e.data;

    const moves = arbiter.getBoardValidMoves({
        position: currentPosition,
        prevPosition,
        playerColor: playerTurn,
        castleDirection,
        gameVariant: gameVariant
    });

    const legalMoves = moves.filter((move) => {
        const piece = currentPosition[move.rank][move.file];
        const captured = currentPosition[move.targetRank][move.targetFile];
        currentPosition[move.targetRank][move.targetFile] = piece;
        currentPosition[move.rank][move.file] = "";
        const isCheck = arbiter.isKingInCheck({ position: currentPosition, playerColor: playerTurn });
        currentPosition[move.rank][move.file] = piece;
        currentPosition[move.targetRank][move.targetFile] = captured;
        return !isCheck;
    });

    if (legalMoves.length === 0) {
        self.postMessage({ chosenMove: null });
        return;
    }

    const scoredMoves = legalMoves.map((move) => {
        const piece = currentPosition[move.rank][move.file];
        const captured = makeMoveOnBoard(currentPosition, move);

        const nextIsMaximizing = playerTurn === "white" ? false : true;
        const score = minimax(
            currentPosition,
            depth - 1,
            nextIsMaximizing,
            -Infinity,
            Infinity,
            castleDirection,
            currentPosition,
            gameVariant
        );

        unmakeMoveOnBoard(currentPosition, move, piece, captured);

        return { ...move, score, piece };
    });

    scoredMoves.sort((a, b) =>
        playerTurn === "white" ? b.score - a.score : a.score - b.score
    );

    const bestScore = scoredMoves[0].score;
    const topMoves = scoredMoves.filter(m => m.score === bestScore);

    if (topMoves.length > 1) {
        topMoves.sort((a, b) => {
            const capturedA = currentPosition[a.targetRank][a.targetFile];
            const capturedB = currentPosition[b.targetRank][b.targetFile];
            const typeA = capturedA ? capturedA.replace(/^(white|black)_/, "") : null;
            const typeB = capturedB ? capturedB.replace(/^(white|black)_/, "") : null;
            const valA = typeA ? (PIECE_VALUES[typeA] || 0) : 0;
            const valB = typeB ? (PIECE_VALUES[typeB] || 0) : 0;
            return valB - valA;
        });
    }

    const chosenMove =
        topMoves[
        Math.floor(
            Math.random() * topMoves.length
        )
        ];

    self.postMessage({ chosenMove });
};

export {
    evaluatePosition,
    quiescence,
    isSacrificedPiece,
    getMaterialBalance,
    hasKingAndQueenFork,
    getSacrificeContext,
};
