/**
 * @typedef {Player & {
 *   money?: number
 * }} bigtopPlayer
 */
/**
 * @typedef {Object} bigtopCard
 * @property {number} id
 * @property {number} type
 * @property {string} location
 * @property {number|null} locationArg
 * @property {number[]} covered
 */
/**
 * @typedef {Gamedatas<bigtopPlayer> & {
 *   bank: number,
 *   auctioneer: number,
 *   passedPlayers: number[],
 *   cardTypes: Object,
 *   deckCount: number,
 *   hand: bigtopCard[],
 *   attractions: bigtopCard[],
 *   completed: bigtopCard[],
 *   auction: bigtopCard[],
 *   scoring: Object,
 *   scoringFinished: boolean
 * }} bigtopGamedatas
 */

class PlayerTurn {
    constructor(game, bga) {
        this.game = game;
        this.bga = bga;
    }

    onEnteringState(args, isCurrentPlayerActive) {
        this.game.handSelectionActive = isCurrentPlayerActive;
        this.game.clearCoinRemovalSelection(false);
        if (isCurrentPlayerActive) {
            this.game.showPlayerTable(this.bga.players.getCurrentPlayerId());
        }
        this.game.setCoinMode(isCurrentPlayerActive ? 'turn' : null, {}, args.removable);
        this.game.showPlayerTurnStatus(isCurrentPlayerActive);
        document.getElementById('bigtop-hand-area').classList.toggle('bigtop-selectable', isCurrentPlayerActive);
    }

    onLeavingState() {
        this.game.handSelectionActive = false;
        this.game.clearAuctionSelection();
        this.game.clearCoinRemovalSelection(false);
        this.game.setCoinMode(null, {});
        document.getElementById('bigtop-hand-area').classList.remove('bigtop-selectable');
    }
}

class Auction {
    constructor(game, bga) {
        this.game = game;
        this.bga = bga;
    }

    onEnteringState(args, isCurrentPlayerActive) {
        this.game.auctionArgs = args;
        this.game.auctionActive = isCurrentPlayerActive;
        this.game.clearCoinRemovalSelection(false);
        if (isCurrentPlayerActive) {
            this.game.showPlayerTable(this.bga.players.getCurrentPlayerId());
        }
        this.game.setCoinMode(isCurrentPlayerActive ? 'auction' : null, {}, args.removable);
        this.game.showAuctionStatus();
    }

    onLeavingState() {
        this.game.auctionArgs = null;
        this.game.auctionActive = false;
        this.game.clearCoinRemovalSelection(false);
        this.game.setCoinMode(null, {});
        document.getElementById('bigtop-bid-controls').hidden = true;
    }
}

class PlaceCoins {
    constructor(game, bga) {
        this.game = game;
        this.bga = bga;
    }

    onEnteringState(args, isCurrentPlayerActive) {
        this.game.placeCoinsArgs = args;
        this.game.placeCoinsActive = isCurrentPlayerActive;
        this.game.clearCoinRemovalSelection(false);
        if (isCurrentPlayerActive) {
            this.game.showPlayerTable(this.bga.players.getCurrentPlayerId());
        }
        this.game.setCoinMode(isCurrentPlayerActive ? 'place' : null, args.placeable, args.removable);
        this.game.showPlaceCoinsStatus();
    }

    onLeavingState() {
        this.game.placeCoinsArgs = null;
        this.game.placeCoinsActive = false;
        this.game.clearCoinRemovalSelection(false);
        this.game.setCoinMode(null, {});
    }
}

class Payment {
    constructor(game, bga) {
        this.game = game;
        this.bga = bga;
    }

    onEnteringState(args, isCurrentPlayerActive) {
        this.game.paymentArgs = args;
        this.game.paymentActive = isCurrentPlayerActive;
        this.game.clearCoinRemovalSelection(false);
        if (isCurrentPlayerActive) {
            this.game.showPlayerTable(this.bga.players.getCurrentPlayerId());
        }
        this.game.setCoinMode(isCurrentPlayerActive ? 'payment' : null, {});
        this.game.showPaymentStatus();
    }

    onLeavingState() {
        this.game.paymentArgs = null;
        this.game.paymentActive = false;
        this.game.clearCoinRemovalSelection(false);
        this.game.setCoinMode(null, {});
    }
}

class EffectCoins {
    constructor(game, bga) {
        this.game = game;
        this.bga = bga;
    }

    onEnteringState(args, isCurrentPlayerActive) {
        this.bga.statusBar.setTitle(isCurrentPlayerActive
            ? _('${you} must place coins for the immediate effect')
            : _('${actplayer} must place coins for an immediate effect')
        );
        if (isCurrentPlayerActive) {
            this.game.showPlayerTable(this.bga.players.getCurrentPlayerId());
        }
        this.game.setCoinMode(isCurrentPlayerActive ? 'effect' : null, args.targets);
    }

    onLeavingState() {
        this.game.setCoinMode(null, {});
    }
}

export class Game {
    constructor(bga) {
        this.bga = bga;
        this.bga.states.register('PlayerTurn', new PlayerTurn(this, bga));
        this.bga.states.register('Auction', new Auction(this, bga));
        this.bga.states.register('PlaceCoins', new PlaceCoins(this, bga));
        this.bga.states.register('Payment', new Payment(this, bga));
        this.bga.states.register('EffectCoins', new EffectCoins(this, bga));
        this.moneyCounters = {};
        this.auctionArgs = null;
        this.auctionActive = false;
        this.handSelectionActive = false;
        this.auctionConfirmationPending = false;
        this.selectedAuctionCard = null;
        this.auctionPassesAnimation = null;
        this.coinMode = null;
        this.placeable = {};
        this.removable = {};
        this.selectedCoinRemoval = null;
        this.placeCoinsArgs = null;
        this.placeCoinsActive = false;
        this.paymentArgs = null;
        this.paymentActive = false;
        this.uiListeners = new AbortController();
    }

    destroy() {
        this.uiListeners.abort();
        this.auctionPassesAnimation?.cancel();
        this.auctionPassesAnimation = null;
        this.clearCoinRemovalSelection(false);
        this.hideAllCardTooltips();
    }

    /** @param {bigtopGamedatas} gamedatas */
    setup(gamedatas) {
        this.uiListeners.abort();
        this.uiListeners = new AbortController();
        this.gamedatas = gamedatas;
        this.cardTypes = gamedatas.cardTypes;

        this.bga.gameArea.getElement().insertAdjacentHTML('beforeend', `
            <div id="bigtop-game">
                <div id="bigtop-common">
                    <div id="bigtop-scene" class="bigtop-scene" aria-hidden="true">
                        <div class="bigtop-layer bigtop-tent" data-depth="4"></div>
                        <div class="bigtop-layer bigtop-tent-wall" data-depth="6"></div>
                        <div class="bigtop-layer bigtop-garland" data-depth="9"></div>
                        <div class="bigtop-layer bigtop-floor" data-depth="3"></div>
                        <div class="bigtop-layer" data-depth="12">
                            <div class="bigtop-ring-wrap">
                                <div class="bigtop-arena"></div>
                            </div>
                        </div>
                        <div class="bigtop-layer bigtop-beam bigtop-b1" data-depth="7"></div>
                        <div class="bigtop-layer bigtop-beam bigtop-b2" data-depth="7"></div>
                        <div class="bigtop-layer bigtop-beam bigtop-b3" data-depth="5"></div>
                        <div class="bigtop-layer bigtop-dust-layer" data-depth="14"></div>
                        <div class="bigtop-layer bigtop-curtain bigtop-left" data-depth="16"></div>
                        <div class="bigtop-layer bigtop-curtain bigtop-right" data-depth="16"></div>
                        <div class="bigtop-layer bigtop-valance" data-depth="18"></div>
                        <div class="bigtop-layer bigtop-fringe" data-depth="18"></div>
                        <div class="bigtop-layer bigtop-vignette"></div>
                    </div>
                    <div id="bigtop-deck" class="bigtop-common-section">
                        <h3>${_('Attraction deck')}</h3>
                        <div id="bigtop-deck-card"></div>
                        <div class="bigtop-deck-count">${_('Cards')}: <span id="bigtop-deck-count"></span></div>
                    </div>
                    <div id="bigtop-auction-area" class="bigtop-common-section" hidden>
                        <div id="bigtop-auction-owner" class="bigtop-auction-owner">
                            <span class="bigtop-auction-owner-token bigtop-auctioneer-token" role="img" aria-label="${_('Auctioneer')}" title="${_('Auctioneer')}"></span>
                            <span id="bigtop-auction-owner-name"></span>
                        </div>
                        <div id="bigtop-auction"></div>
                        <div id="bigtop-current-bid"></div>
                        <div id="bigtop-bid-controls" hidden>
                            <button id="bigtop-bid-decrease" class="bigtop-bid-step" type="button" aria-label="${_('Decrease bid')}">−</button>
                            <output id="bigtop-bid-value" aria-label="${_('Your bid')}" aria-live="polite"></output>
                            <button id="bigtop-bid-increase" class="bigtop-bid-step" type="button" aria-label="${_('Increase bid')}">+</button>
                        </div>
                    </div>
                    <div id="bigtop-auction-passes" class="bigtop-auction-passes" hidden>
                        <h3>${_('Out of auction')}</h3>
                        <ul id="bigtop-auction-passed-players"></ul>
                    </div>
                    <div id="bigtop-bank-area" class="bigtop-common-section">
                        <h3>${_('Bank')}</h3>
                        <div class="bigtop-bank"><span id="bigtop-bank-counter"></span><span class="bigtop-bank-coin" role="img" aria-label="${_('Coins')}"></span></div>
                    </div>
                </div>
                <div id="bigtop-player-tables">
                    <button id="bigtop-player-previous" class="bigtop-player-arrow bigtop-player-previous" type="button" hidden>‹</button>
                    <button id="bigtop-player-next" class="bigtop-player-arrow bigtop-player-next" type="button" hidden>›</button>
                    <div id="bigtop-player-track"></div>
                </div>
                <div id="bigtop-hand-area">
                    <h3>${_('Your hand')}</h3>
                    <div id="bigtop-hand"></div>
                </div>
            </div>
        `);

        this.setupArena();
        this.setupBidStepper();
        document.getElementById('bigtop-deck-card').appendChild(this.createCard({ id: 0, type: 0 }));
        document.getElementById('bigtop-deck-count').textContent = gamedatas.deckCount;

        this.bankCounter = new ebg.counter();
        this.bankCounter.create('bigtop-bank-counter', {
            value: gamedatas.bank,
            tableCounter: 'bank',
        });

        const playerIds = Object.values(gamedatas.players).map(player => Number(player.id));
        this.visiblePlayerId = this.bga.players.getCurrentPlayerId();
        if (!playerIds.includes(this.visiblePlayerId)) {
            this.visiblePlayerId = playerIds[0];
        }
        this.playerIds = [
            this.visiblePlayerId,
            ...playerIds.filter(playerId => playerId !== this.visiblePlayerId),
        ];
        Object.values(gamedatas.players).forEach(player => {
            const playerId = Number(player.id);
            if (player.money !== undefined) {
                this.bga.playerPanels.getElement(playerId).insertAdjacentHTML('beforeend', `
                    <span class="bigtop-player-bank">${_('Bank')}: <span id="bigtop-money-counter-${playerId}"></span> <span class="bigtop-money-icon" role="img" aria-label="${_('Coins')}"></span></span>
                `);
                const counter = new ebg.counter();
                counter.create(`bigtop-money-counter-${playerId}`, {
                    value: player.money,
                    playerCounter: 'money',
                    playerId,
                });
                this.moneyCounters[playerId] = counter;
            }
            this.bga.playerPanels.getElement(playerId).insertAdjacentHTML('beforeend', `
                <span id="bigtop-player-auctioneer-${playerId}" class="bigtop-player-auctioneer bigtop-auctioneer-token" data-player-id="${playerId}" role="img" aria-label="${_('Auctioneer')}" title="${_('Auctioneer')}" hidden></span>
            `);
            const scoreValue = document.getElementById(`player_score_${playerId}`);
            if (scoreValue && playerId === this.bga.players.getCurrentPlayerId()) {
                scoreValue.classList.add('bigtop-player-score-value');
                scoreValue.tabIndex = 0;
                scoreValue.setAttribute('role', 'button');
                scoreValue.setAttribute('aria-label', _('View current scoring'));
                scoreValue.title = _('View current scoring');
                scoreValue.addEventListener('click', () => this.showCurrentScoring());
                scoreValue.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        this.showCurrentScoring();
                    }
                });
            }

            const table = document.createElement('section');
            table.id = `bigtop-player-table-${playerId}`;
            table.className = 'bigtop-player-table';
            const title = document.createElement('h3');
            title.textContent = player.name;
            if (player.color) {
                title.style.color = `#${player.color.replace(/^#/, '')}`;
            }
            table.appendChild(title);
            if (playerId === this.bga.players.getCurrentPlayerId()) {
                table.insertAdjacentHTML('beforeend', `
                    <div class="bigtop-behind" aria-label="${_('Coins behind your screen')}"><span id="bigtop-behind-counter"></span> <span class="bigtop-money-icon" role="img" aria-label="${_('Coins')}"></span></div>
                `);
            }
            table.insertAdjacentHTML('beforeend', `
                <div class="bigtop-player-cards">
                    <div class="bigtop-card-row bigtop-attractions-row" id="bigtop-attractions-${playerId}"></div>
                    <div class="bigtop-completed-area">
                        <h3 class="bigtop-completed-heading">
                            <span class="bigtop-completed-stars" title="${_('Stars on completed attractions')}">
                                <span class="bigtop-completed-star-icon" role="img" aria-label="${_('Stars')}"></span>
                                <span id="bigtop-completed-stars-${playerId}">0</span>
                            </span>
                            <button class="bigtop-completed-toggle" type="button" data-player-id="${playerId}" aria-expanded="false" aria-controls="bigtop-completed-content-${playerId}">
                                <span>${_('Completed')} (<span id="bigtop-completed-count-${playerId}">0</span>)</span>
                                <span class="bigtop-completed-arrow" aria-hidden="true"></span>
                            </button>
                        </h3>
                        <div class="bigtop-completed-content" id="bigtop-completed-content-${playerId}" hidden>
                            <div class="bigtop-card-row bigtop-completed-row" id="bigtop-completed-${playerId}"></div>
                        </div>
                    </div>
                </div>
            `);
            document.getElementById('bigtop-player-track').appendChild(table);
        });
        this.updateAuctioneer(gamedatas.auctioneer);
        this.updateScoring(gamedatas.scoring);

        this.playerIds.forEach(playerId => {
            document.getElementById('bigtop-player-track').appendChild(
                document.getElementById(`bigtop-player-table-${playerId}`),
            );
        });

        gamedatas.attractions.forEach(card => {
            document.getElementById(`bigtop-attractions-${card.locationArg}`).appendChild(this.createCard(card));
        });
        gamedatas.completed.forEach(card => {
            document.getElementById(`bigtop-completed-${card.locationArg}`).appendChild(this.createCard(card));
        });
        this.playerIds.forEach(playerId => this.updateCompletedCount(playerId));
        gamedatas.auction.forEach(card => {
            document.getElementById('bigtop-auction').appendChild(this.createCard(card));
        });
        gamedatas.hand.forEach(card => {
            document.getElementById('bigtop-hand').appendChild(this.createCard(card));
        });
        this.updateAuctionVisibility();
        this.updateAuctionPasses(gamedatas.auction.length > 0 ? gamedatas.passedPlayers : [], false);

        document.getElementById('bigtop-hand').addEventListener('click', event => this.onHandClick(event));
        document.getElementById('bigtop-player-tables').addEventListener('click', event => this.onCoinSlotClick(event));
        document.getElementById('bigtop-player-tables').addEventListener('click', event => {
            const button = event.target.closest('.bigtop-completed-toggle');
            if (button) {
                this.toggleCompletedArea(Number(button.dataset.playerId));
            }
        });
        this.setupPlayerSlider();
        this.updateBehindMoney();
        const uiListenerSignal = this.uiListeners.signal;
        window.addEventListener('scroll', () => this.hideAllCardTooltips(), {
            capture: true,
            signal: uiListenerSignal,
        });
        window.addEventListener('resize', () => this.hideAllCardTooltips(), { signal: uiListenerSignal });
        window.addEventListener('blur', () => this.hideAllCardTooltips(), { signal: uiListenerSignal });
        document.addEventListener('click', event => this.onDocumentClick(event), { signal: uiListenerSignal });
        this.bga.notifications.setupPromiseNotifications();
        if (gamedatas.scoringFinished) {
            this.showCurrentScoring();
        }
    }

    setupPlayerSlider() {
        if (!this.playerIds.includes(this.visiblePlayerId)) {
            this.visiblePlayerId = this.playerIds[0];
        }
        document.getElementById('bigtop-player-previous').addEventListener('click', () => this.slidePlayer(-1));
        document.getElementById('bigtop-player-next').addEventListener('click', () => this.slidePlayer(1));
        window.addEventListener('resize', () => this.updatePlayerSliderHeight());
        this.updatePlayerSlider();
    }

    showPlayerTable(playerId) {
        if (!this.playerIds.includes(playerId) || this.visiblePlayerId === playerId) {
            return;
        }
        this.hideAllCardTooltips();
        this.visiblePlayerId = playerId;
        this.updatePlayerSlider();
    }

    slidePlayer(direction) {
        const currentIndex = this.playerIds.indexOf(this.visiblePlayerId);
        const nextIndex = Math.max(0, Math.min(this.playerIds.length - 1, currentIndex + direction));
        if (nextIndex === currentIndex) {
            return;
        }
        this.hideAllCardTooltips();
        this.visiblePlayerId = this.playerIds[nextIndex];
        this.updatePlayerSlider();
    }

    updatePlayerSlider() {
        const currentIndex = this.playerIds.indexOf(this.visiblePlayerId);
        document.getElementById('bigtop-player-track').style.transform = `translateX(-${currentIndex * 100}%)`;
        this.playerIds.forEach(playerId => {
            const table = document.getElementById(`bigtop-player-table-${playerId}`);
            const isVisible = playerId === this.visiblePlayerId;
            table.inert = !isVisible;
            table.setAttribute('aria-hidden', String(!isVisible));
        });

        const updateArrow = (elementId, playerId, label) => {
            const arrow = document.getElementById(elementId);
            arrow.hidden = playerId === undefined;
            if (playerId !== undefined) {
                const text = `${label}: ${this.gamedatas.players[playerId].name}`;
                arrow.setAttribute('aria-label', text);
                arrow.title = text;
            }
        };
        updateArrow('bigtop-player-previous', this.playerIds[currentIndex - 1], _('Previous player'));
        updateArrow('bigtop-player-next', this.playerIds[currentIndex + 1], _('Next player'));
        this.updatePlayerSliderHeight();
    }

    updatePlayerSliderHeight() {
        const table = document.getElementById(`bigtop-player-table-${this.visiblePlayerId}`);
        if (table) {
            const style = window.getComputedStyle(table);
            const verticalMargins = parseFloat(style.marginTop) + parseFloat(style.marginBottom);
            document.getElementById('bigtop-player-track').style.height = `${table.offsetHeight + verticalMargins}px`;
        }
    }

    updateAuctioneer(playerId) {
        document.querySelectorAll('.bigtop-player-auctioneer').forEach(token => {
            token.hidden = Number(token.dataset.playerId) !== Number(playerId);
        });
        const player = Object.values(this.gamedatas.players)
            .find(candidate => Number(candidate.id) === Number(playerId));
        const ownerName = document.getElementById('bigtop-auction-owner-name');
        ownerName.textContent = player?.name ?? '';
        ownerName.style.color = player?.color ? `#${player.color.replace(/^#/, '')}` : '';
    }

    updateScoring(scoring) {
        if (!scoring) {
            return;
        }
        this.scoring = scoring;
        Object.entries(scoring.scores).forEach(([playerId, score]) => {
            this.bga.playerPanels.getScoreCounter(Number(playerId)).setValue(Number(score.total));
        });
    }

    showCurrentScoring() {
        if (!this.scoring?.table) {
            return;
        }

        const wrapper = document.createElement('div');
        wrapper.className = 'bigtop-scoring-table-wrapper';
        const table = document.createElement('table');
        table.className = 'bigtop-scoring-table';
        const body = document.createElement('tbody');
        this.scoring.table.forEach((row, rowIndex) => {
            const rowElement = document.createElement('tr');
            row.forEach((cell, columnIndex) => {
                const cellElement = document.createElement(rowIndex === 0 || columnIndex === 0 ? 'th' : 'td');
                cellElement.scope = rowIndex === 0 ? 'col' : columnIndex === 0 ? 'row' : '';
                if (typeof cell === 'string') {
                    cellElement.innerHTML = cell;
                } else if (cell.args.player_id !== undefined) {
                    const playerId = Number(cell.args.player_id);
                    const playerName = document.createElement('span');
                    playerName.textContent = cell.args.player_name;
                    const player = this.gamedatas.players[playerId];
                    if (player?.color) {
                        playerName.style.color = `#${player.color.replace(/^#/, '')}`;
                    }
                    cellElement.appendChild(playerName);
                } else {
                    cellElement.innerHTML = this.formatScoringCell(cell);
                }
                rowElement.appendChild(cellElement);
            });
            body.appendChild(rowElement);
        });
        table.appendChild(body);
        wrapper.appendChild(table);
        const final = Boolean(this.gamedatas.scoringFinished);
        this.bga.dialogs.generic(final ? _('Final scoring') : _('Current scoring'), wrapper.outerHTML, {
            id: final ? 'bigtop-final-scoring' : 'bigtop-current-scoring',
            maxWidth: 1100,
        });
    }

    formatScoringCell(cell) {
        const args = {};
        const translatedArgs = cell.args?.i18n ?? [];
        Object.entries(cell.args ?? {}).forEach(([key, value]) => {
            if (key === 'i18n') {
                return;
            }
            if (translatedArgs.includes(key) && typeof value === 'string') {
                args[key] = value === '' ? '' : _(value);
            } else if (value && typeof value === 'object' && typeof value.str === 'string') {
                args[key] = this.formatScoringCell(value);
            } else {
                args[key] = value;
            }
        });
        return this.bga.gameui.format_string(_(cell.str), args);
    }

    updateCompletedCount(playerId) {
        const cards = [...document.getElementById(`bigtop-completed-${playerId}`).children];
        document.getElementById(`bigtop-completed-count-${playerId}`).textContent = cards.length;
        const stars = cards.reduce(
            (total, card) => total + Number(this.cardTypes[card.dataset.cardType]?.stars ?? 0),
            0,
        );
        document.getElementById(`bigtop-completed-stars-${playerId}`).textContent = stars;
    }

    toggleCompletedArea(playerId) {
        if (document.getElementById(`bigtop-completed-${playerId}`).children.length === 0) {
            return;
        }
        const area = document.querySelector(`#bigtop-player-table-${playerId} .bigtop-completed-area`);
        const content = document.getElementById(`bigtop-completed-content-${playerId}`);
        const button = document.querySelector(`.bigtop-completed-toggle[data-player-id="${playerId}"]`);
        if (content.dataset.animating === 'true') {
            return;
        }

        const expanded = !area.classList.contains('bigtop-expanded');
        area.classList.toggle('bigtop-expanded', expanded);
        button.setAttribute('aria-expanded', String(expanded));
        const immediate = !this.bga.gameui.bgaAnimationsActive()
            || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (immediate) {
            content.hidden = !expanded;
            this.updatePlayerSliderHeight();
            return;
        }

        content.dataset.animating = 'true';
        content.hidden = false;
        const startHeight = expanded ? 0 : content.getBoundingClientRect().height;
        const endHeight = expanded ? content.scrollHeight : 0;
        content.classList.add('bigtop-completed-animating');
        this.updatePlayerSliderHeight();
        const animation = content.animate([
            { height: `${startHeight}px`, opacity: expanded ? 0 : 1 },
            { height: `${endHeight}px`, opacity: expanded ? 1 : 0 },
        ], {
            duration: 300,
            easing: 'ease-in-out',
        });
        const finish = () => {
            content.hidden = !expanded;
            content.classList.remove('bigtop-completed-animating');
            delete content.dataset.animating;
            this.updatePlayerSliderHeight();
        };
        animation.finished.then(finish, finish);
    }

    setupBidStepper() {
        const bidValue = document.getElementById('bigtop-bid-value');
        document.getElementById('bigtop-bid-decrease').addEventListener('click', () => {
            this.changeBid(Number(bidValue.dataset.value) - 1);
        });
        document.getElementById('bigtop-bid-increase').addEventListener('click', () => {
            this.changeBid(Number(bidValue.dataset.value) + 1);
        });
    }

    clampBid(value) {
        const bidValue = document.getElementById('bigtop-bid-value');
        const min = Number(bidValue.dataset.min);
        const max = Number(bidValue.dataset.max);
        const normalized = Number.isFinite(value) ? Math.round(value) : min;
        return Math.min(max, Math.max(min, normalized));
    }

    updateBidStepper() {
        const bidValue = document.getElementById('bigtop-bid-value');
        const value = this.clampBid(Number(bidValue.dataset.value));
        bidValue.dataset.value = value;
        bidValue.textContent = value;
        this.bidValue = value;
        document.getElementById('bigtop-bid-decrease').disabled = value <= Number(bidValue.dataset.min);
        document.getElementById('bigtop-bid-increase').disabled = value >= Number(bidValue.dataset.max);
    }

    changeBid(value) {
        const bidValue = document.getElementById('bigtop-bid-value');
        const previousValue = this.bidValue ?? Number(bidValue.dataset.value);
        bidValue.dataset.value = this.clampBid(value);
        this.updateBidStepper();
        if (this.bidValue !== previousValue) {
            this.animateBidValue(this.bidValue > previousValue ? 1 : -1);
        }
    }

    animateBidValue(direction) {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }
        const bidValue = document.getElementById('bigtop-bid-value');
        const scale = direction > 0 ? 1.35 : 0.7;
        bidValue.getAnimations().forEach(animation => animation.cancel());
        bidValue.animate([
            { transform: 'scale(1)' },
            { transform: `scale(${scale})`, offset: 0.45 },
            { transform: 'scale(1)' },
        ], {
            duration: 320,
            easing: 'ease-out',
        });
    }

    setupArena() {
        const scene = document.getElementById('bigtop-scene');
        const arena = scene.querySelector('.bigtop-arena');
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        for (let i = 0; i < 46; i++) {
            const angle = (i / 46) * Math.PI * 2 - Math.PI / 2;
            const bulb = document.createElement('i');
            bulb.className = `bigtop-bulb${i % 4 === 2 ? ' bigtop-alt' : ''}`;
            bulb.style.left = `${50 + Math.cos(angle) * 50.6}%`;
            bulb.style.top = `${50 + Math.sin(angle) * 50.6}%`;
            bulb.style.animationDelay = `${-(i * 0.13)}s`;
            bulb.style.animationDuration = `${1.6 + (i % 5) * 0.17}s`;
            arena.appendChild(bulb);
        }

        const garland = scene.querySelector('.bigtop-garland');
        const strands = [
            { x0: 4, y0: 10, x1: 50, y1: 26, n: 16 },
            { x0: 96, y0: 10, x1: 50, y1: 26, n: 16 },
            { x0: 12, y0: 22, x1: 50, y1: 34, n: 12 },
            { x0: 88, y0: 22, x1: 50, y1: 34, n: 12 },
        ];
        strands.forEach((strand, strandIndex) => {
            for (let i = 0; i <= strand.n; i++) {
                const t = i / strand.n;
                const bulb = document.createElement('i');
                bulb.className = `bigtop-bulb${(i + strandIndex) % 3 === 1 ? ' bigtop-alt' : ''}`;
                bulb.style.left = `${strand.x0 + (strand.x1 - strand.x0) * t}%`;
                bulb.style.top = `${strand.y0 + (strand.y1 - strand.y0) * t + Math.sin(t * Math.PI) * 7}%`;
                bulb.style.animationDelay = `${-(i * 0.31 + strandIndex)}s`;
                bulb.style.animationDuration = `${1.5 + ((i + strandIndex) % 4) * 0.22}s`;
                garland.appendChild(bulb);
            }
        });

        if (!reduceMotion) {
            const dustLayer = scene.querySelector('.bigtop-dust-layer');
            for (let i = 0; i < 30; i++) {
                const particle = document.createElement('i');
                const size = 2 + Math.random() * 3;
                particle.className = 'bigtop-dust';
                particle.style.width = `${size}px`;
                particle.style.height = `${size}px`;
                particle.style.left = `${18 + Math.random() * 64}%`;
                particle.style.top = `${38 + Math.random() * 52}%`;
                particle.style.animationDuration = `${9 + Math.random() * 14}s`;
                particle.style.animationDelay = `${-Math.random() * 18}s`;
                dustLayer.appendChild(particle);
            }
        }

        if (reduceMotion || !window.matchMedia('(pointer: fine)').matches) {
            return;
        }
        const layers = Array.from(scene.querySelectorAll('.bigtop-layer[data-depth]'));
        let targetX = 0;
        let targetY = 0;
        let currentX = 0;
        let currentY = 0;
        let animationFrame = null;
        const animate = () => {
            currentX += (targetX - currentX) * 0.06;
            currentY += (targetY - currentY) * 0.06;
            layers.forEach(layer => {
                const depth = Number(layer.dataset.depth) || 0;
                layer.style.transform = `translate3d(${currentX * depth}px, ${currentY * depth * 0.6}px, 0)`;
            });
            if (Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05) {
                animationFrame = requestAnimationFrame(animate);
            } else {
                animationFrame = null;
            }
        };
        document.getElementById('bigtop-game').addEventListener('pointermove', event => {
            const bounds = scene.getBoundingClientRect();
            targetX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
            targetY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
            if (!animationFrame) {
                animationFrame = requestAnimationFrame(animate);
            }
        }, { passive: true });
    }

    showAuctionStatus() {
        const args = this.auctionArgs;
        if (!args) {
            return;
        }
        this.updateBid(args.currentBid, args.highBidder);
        this.bga.statusBar.removeActionButtons();
        this.bga.statusBar.setTitle(this.auctionActive
            ? _('${you} must increase the bid or pass')
            : _('${actplayer} must increase the bid or pass')
        );

        const controls = document.getElementById('bigtop-bid-controls');
        controls.hidden = !this.auctionActive;
        if (!this.auctionActive) {
            return;
        }

        const playerId = this.bga.players.getCurrentPlayerId();
        const maxBid = this.moneyCounters[playerId]?.getValue() ?? 0;
        const bidValue = document.getElementById('bigtop-bid-value');
        bidValue.dataset.min = args.minBid;
        bidValue.dataset.max = maxBid;
        bidValue.dataset.value = Math.min(args.minBid, maxBid);
        this.updateBidStepper();

        if (args.minBid <= maxBid) {
            this.bga.statusBar.addActionButton(_('Bid'), () => {
                this.bga.actions.performAction('actBid', { bid: Number(bidValue.dataset.value) });
            });
        }
        this.bga.statusBar.addActionButton(
            _('Pass'),
            () => this.bga.actions.performAction('actPass'),
            { color: 'secondary' },
        );
    }

    showPlayerTurnStatus(isCurrentPlayerActive = true) {
        this.bga.statusBar.removeActionButtons();
        this.bga.statusBar.setTitle(isCurrentPlayerActive
            ? _('${you} must choose an attraction to auction')
            : _('${actplayer} must choose an attraction to auction')
        );
    }

    onHandClick(event) {
        if (!this.handSelectionActive) {
            return;
        }
        const card = event.target.closest('[data-card-id]');
        if (!card) {
            return;
        }
        this.clearCoinRemovalSelection(false);
        if (this.selectedAuctionCard === card) {
            this.clearAuctionSelection();
            this.showPlayerTurnStatus();
            return;
        }

        this.clearAuctionSelection();
        this.auctionConfirmationPending = true;
        this.selectedAuctionCard = card;
        card.classList.add('bigtop-card-auction-selected');
        this.bga.statusBar.setTitle(_('Do you really want to send this card to auction?'));
        this.bga.statusBar.addActionButton(_('Confirm auction'), () => {
            this.clearAuctionSelection();
            this.bga.actions.performAction('actAuctionCard', { cardId: Number(card.dataset.cardId) });
        });
        this.bga.statusBar.addActionButton(_('Cancel'), () => {
            this.clearAuctionSelection();
            this.showPlayerTurnStatus();
        }, { color: 'secondary' });
    }

    clearAuctionSelection() {
        this.auctionConfirmationPending = false;
        this.selectedAuctionCard?.classList.remove('bigtop-card-auction-selected');
        this.selectedAuctionCard = null;
        this.bga.statusBar.removeActionButtons();
    }

    showPlaceCoinsStatus() {
        const args = this.placeCoinsArgs;
        if (!args) {
            return;
        }
        this.bga.statusBar.removeActionButtons();
        this.bga.statusBar.setTitle(this.placeCoinsActive
            ? _('${you} may place or take back coins, then continue')
            : _('${actplayer} may place or take back coins')
        );
        if (!this.placeCoinsActive || !args.hasActions) {
            return;
        }
        this.bga.statusBar.addActionButton(
            _('Continue auction'),
            async () => {
                if (args.canPlace) {
                    const choicePromise = this.bga.dialogs.multipleChoice(
                        _('You can still place coins on your cards. Continue auction?'),
                        {
                            continue: _('Continue'),
                            cancel: _('Cancel'),
                        },
                    );
                    document.querySelector('.multiplechoice_btn[data-key="cancel"]')
                        ?.classList.replace('bgabutton_blue', 'bgabutton_gray');
                    const choice = await choicePromise;
                    if (choice !== 'continue') {
                        return;
                    }
                }
                this.bga.actions.performAction('actFinishPlacement');
            },
        );
    }

    showPaymentStatus() {
        const args = this.paymentArgs;
        if (!args) {
            return;
        }
        this.bga.statusBar.removeActionButtons();
        this.bga.statusBar.setTitle(this.paymentActive
            ? _('${you} must pay the winning bid')
            : _('${actplayer} must pay the winning bid')
        );
        if (this.paymentActive) {
            const label = _('Pay ${bid}').replace('${bid}', args.bid);
            this.bga.statusBar.addActionButton(
                label,
                () => this.bga.actions.performAction('actPay'),
            );
        }
    }

    selectCoinRemoval(slot) {
        if (this.selectedCoinRemoval === slot) {
            this.clearCoinRemovalSelection();
            return;
        }
        this.clearCoinRemovalSelection(false);
        if (this.coinMode === 'turn') {
            this.clearAuctionSelection();
        }
        this.selectedCoinRemoval = slot;
        slot.classList.add('bigtop-coin-removal-selected');
        this.bga.statusBar.removeActionButtons();
        this.bga.statusBar.setTitle(_('Do you want to take this coin back behind your screen?'));
        this.bga.statusBar.addActionButton(_('Take coin back'), () => {
            const cardId = Number(slot.dataset.cardId ?? slot.closest('[data-card-id]').dataset.cardId);
            const circleIndex = Number(slot.dataset.circleIndex);
            this.clearCoinRemovalSelection();
            this.bga.actions.performAction('actRemoveCoin', { cardId, circleIndex });
        });
        this.bga.statusBar.addActionButton(_('Cancel'), () => {
            this.clearCoinRemovalSelection();
        }, { color: 'secondary' });
    }

    clearCoinRemovalSelection(restoreStatus = true) {
        document.querySelectorAll('.bigtop-coin-removal-selected').forEach(slot => {
            slot.classList.remove('bigtop-coin-removal-selected');
        });
        this.selectedCoinRemoval = null;
        if (restoreStatus && this.coinMode === 'payment') {
            this.showPaymentStatus();
        } else if (restoreStatus && this.coinMode === 'auction') {
            this.showAuctionStatus();
        } else if (restoreStatus && this.coinMode === 'turn') {
            this.showPlayerTurnStatus();
        } else if (restoreStatus) {
            this.showPlaceCoinsStatus();
        }
    }

    onDocumentClick(event) {
        if (this.selectedCoinRemoval
            && !event.target.closest('.bigtop-coin-slot.bigtop-actionable')) {
            this.clearCoinRemovalSelection();
        }
    }

    onCoinSlotClick(event) {
        const slot = event.target.closest('.bigtop-coin-slot.bigtop-actionable');
        if (!slot || !this.coinMode) {
            return;
        }

        const card = slot.closest('[data-card-id]');
        const cardId = Number(card.dataset.cardId);
        const circleIndex = Number(slot.dataset.circleIndex);
        if (this.coinMode === 'effect') {
            this.bga.actions.performAction('actEffectPlaceCoin', { cardId, circleIndex });
        } else if (slot.classList.contains('bigtop-covered')) {
            this.selectCoinRemoval(slot);
        } else {
            this.clearCoinRemovalSelection();
            this.bga.actions.performAction('actPlaceCoin', { cardId, circleIndex });
        }
    }

    setCoinMode(mode, placeable, removable = {}) {
        this.coinMode = mode;
        this.placeable = placeable || {};
        this.removable = removable || {};
        document.querySelectorAll('.bigtop-card-coin-action').forEach(card => {
            card.classList.remove('bigtop-card-coin-action');
        });
        document.querySelectorAll('.bigtop-coin-slot').forEach(slot => {
            slot.classList.remove('bigtop-actionable');
            slot.tabIndex = -1;
        });
        if (!mode) {
            return;
        }

        const playerId = this.bga.players.getCurrentPlayerId();
        const root = document.getElementById(`bigtop-attractions-${playerId}`);
        if (mode === 'place' || mode === 'effect') {
            Object.entries(this.placeable).forEach(([cardId, circleIndexes]) => {
                circleIndexes.forEach(circleIndex => {
                    const slot = root.querySelector(`[data-card-id="${cardId}"] [data-circle-index="${circleIndex}"]`);
                    if (slot) {
                        slot.classList.add('bigtop-actionable');
                        slot.tabIndex = 0;
                    }
                });
            });
        }
        if (mode === 'place' || mode === 'turn' || mode === 'auction') {
            Object.entries(this.removable).forEach(([cardId, circleIndexes]) => {
                circleIndexes.forEach(circleIndex => {
                    const slot = root.querySelector(`[data-card-id="${cardId}"] [data-circle-index="${circleIndex}"]`);
                    if (slot) {
                        slot.classList.add('bigtop-actionable');
                        slot.tabIndex = 0;
                    }
                });
            });
        }
        if (mode === 'payment') {
            root.querySelectorAll('.bigtop-coin-slot.bigtop-covered').forEach(slot => {
                slot.classList.add('bigtop-actionable');
                slot.tabIndex = 0;
            });
        }
        root.querySelectorAll('.bigtop-coin-slot.bigtop-actionable:not(.bigtop-covered)').forEach(slot => {
            slot.closest('.bigtop-card-frame').classList.add('bigtop-card-coin-action');
        });
    }

    getCoinLayout(type, circleCount) {
        const cardLayouts = {
            22: { size: 50, points: [[41, 171.92], [140.8, 170], [62.6, 222.52], [121, 222.52]] },
            23: { size: 50, points: [[41.4, 170], [142.2, 170], [61.2, 221.76], [120.6, 219.24]] },
            24: { size: 50, points: [[41.4, 171.36], [142.2, 168.84], [39.6, 224.28], [91.8, 224.28], [144, 224.28]] },
            25: {
                size: 50,
                points: [
                    [41.4, 115.92], [90, 115.92], [144, 115.92],
                    [41.4, 168.84], [90, 168.84], [142.2, 168.84],
                    [39.6, 219.24], [90, 219.24], [142.2, 219.24],
                ],
            },
            26: { size: 50, points: [[36, 221.76], [90, 221.76], [144, 221.76]] },
            27: { size: 50, points: [[43.2, 166.32], [138.6, 166.32], [63, 220], [117, 220]] },
            28: { size: 50, points: [[41.4, 170], [138.6, 170], [57.6, 220], [122.4, 220]] },
            29: { size: 50, points: [[41.4, 168.84], [140.4, 168.84], [36, 221.76], [90, 221.76], [142.2, 221.76]] },
            30: { size: 50, points: [[41.4, 171.36], [140.4, 171.36], [39.6, 221.76], [90, 221.76], [144, 221.76]] },
            31: { size: 50, points: [[43.2, 172], [138.6, 172], [59.4, 222], [122.4, 222]] },
        };
        if (cardLayouts[type]) {
            return cardLayouts[type];
        }
        if (type >= 31 && type <= 34) {
            return {
                size: 50,
                points: [[50, 172], [130, 172], [50, 222], [130, 222]],
            };
        }
        const layouts = {
            2: { size: 50, points: [[50, 220], [130, 220]] },
            3: { size: 50, points: [[30, 220], [90, 220], [150, 220]] },
            4: { size: 50, points: [[50, 170], [130, 170], [50, 220], [130, 220]] },
            5: { size: 50, points: [[50, 181], [130, 181], [30, 230], [90, 230], [150, 230]] },
            9: {
                size: 50,
                points: [
                    [30, 124], [90, 124], [150, 124],
                    [30, 175], [90, 175], [150, 175],
                    [30, 226], [90, 226], [150, 226],
                ],
            },
        };
        return layouts[circleCount] ?? { size: 50, points: [] };
    }

    getCardHelp(type) {
        const definition = this.cardTypes[type];
        if (!definition) {
            return null;
        }
        const effects = {
            draw: _('Immediate effect: draw the top deck card and complete it immediately. Its immediate effect also applies.'),
            bankTwo: _('Immediate effect: place 2 coins from the bank on any free circles of your incomplete attractions.'),
            ownCoin: _('Immediate effect: place one coin from behind your screen on any free circle of your incomplete attractions.'),
        };
        const clowns = {
            perCard: _('Final scoring: 1 point for each of your completed attractions.'),
            perStarCard: _('Final scoring: 2 points for each completed attraction with a star.'),
            perThreeCircles: _('Final scoring: 1 point for every 3 circles on your completed attractions.'),
            perTwoCoins: _('Final scoring: 1 point for every 2 coins instead of 1 point for every 5 coins.'),
            perIncompleteCoin: _('Final scoring: 2 points for each coin on your incomplete attractions.'),
            perLowCard: _('Final scoring: 2 points for each other completed attraction worth no more than 5 points.'),
        };
        return [effects[definition.effect], clowns[definition.clown]].filter(Boolean).join(' ') || null;
    }

    createCard(card) {
        const type = Number(card.type);
        const element = document.createElement('div');
        element.className = 'bigtop-card-frame';
        element.dataset.cardId = card.id;
        element.dataset.cardType = type;

        const art = document.createElement('div');
        const spriteIndex = type === 0 ? 4 : type <= 30 ? type + 5 : type === 35 ? 5 : type - 31;
        const column = spriteIndex % 6;
        const row = Math.floor(spriteIndex / 6);
        art.className = 'bigtop-card';
        art.style.backgroundImage = `url(${this.bga.images.getImgUrl('cards.png')})`;
        art.style.backgroundPosition = `${-column * 180}px ${-row * 252}px`;
        art.setAttribute('role', 'img');
        art.setAttribute('aria-label', type === 0 ? _('Face-down attraction card') : `${_('Card')} ${type}`);
        element.appendChild(art);

        const arrow = document.createElement('span');
        arrow.className = 'bigtop-coin-card-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        element.appendChild(arrow);

        const slots = document.createElement('div');
        slots.className = 'bigtop-coin-slots';
        const bids = this.cardTypes[type]?.bids ?? [];
        const layout = this.getCoinLayout(type, bids.length);
        slots.style.setProperty('--bigtop-coin-size', `${layout.size}px`);
        bids.forEach((bid, circleIndex) => {
            const [x, y] = layout.points[circleIndex];
            const slot = document.createElement('button');
            slot.type = 'button';
            slot.className = 'bigtop-coin-slot';
            slot.dataset.circleIndex = circleIndex;
            slot.dataset.bid = bid;
            slot.tabIndex = -1;
            slot.style.left = `${x / 180 * 100}%`;
            slot.style.top = `${y / 252 * 100}%`;
            slots.appendChild(slot);
        });
        element.appendChild(slots);

        const help = this.getCardHelp(type);
        if (help) {
            element.classList.add('bigtop-card-has-help');
            element.tabIndex = 0;
            const tooltip = document.createElement('div');
            tooltip.id = `bigtop-card-help-${card.id}`;
            tooltip.dataset.cardId = card.id;
            tooltip.className = 'bigtop-card-tooltip';
            tooltip.setAttribute('role', 'tooltip');
            tooltip.textContent = help;
            element.appendChild(tooltip);
            element.setAttribute('aria-describedby', tooltip.id);
            element.addEventListener('pointerenter', event => {
                if (event.pointerType !== 'touch') {
                    this.showCardTooltip(element);
                }
            });
            element.addEventListener('pointerleave', () => this.hideCardTooltip(element, true));
            element.addEventListener('focus', () => {
                if (element.matches(':focus-visible')) {
                    this.showCardTooltip(element);
                }
            });
            element.addEventListener('blur', () => this.hideCardTooltip(element));
        }
        this.updateCardElement(element, card);

        return element;
    }

    showCardTooltip(element) {
        if (!element.isConnected || !element.closest('.bigtop-attractions-row')) {
            return;
        }
        this.hideAllCardTooltips();
        const tooltip = document.getElementById(`bigtop-card-help-${element.dataset.cardId}`);
        if (!tooltip) {
            return;
        }

        document.body.appendChild(tooltip);
        tooltip.hidden = false;
        tooltip.classList.add('bigtop-card-tooltip-floating');
        tooltip.style.left = '0px';
        tooltip.style.top = '0px';
        const cardRect = element.getBoundingClientRect();
        const tooltipRect = tooltip.getBoundingClientRect();
        const left = Math.max(8, Math.min(
            window.innerWidth - tooltipRect.width - 8,
            cardRect.left + cardRect.width / 2 - tooltipRect.width / 2,
        ));
        const above = cardRect.top - tooltipRect.height - 10;
        const top = above >= 8 ? above : cardRect.bottom + 10;
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
    }

    hideCardTooltip(element, pointerLeaving = false) {
        const tooltip = document.getElementById(`bigtop-card-help-${element.dataset.cardId}`);
        if (!tooltip?.classList.contains('bigtop-card-tooltip-floating')
            || element.matches(':focus-visible')
            || (!pointerLeaving && element.matches(':hover'))) {
            return;
        }
        this.restoreCardTooltip(element, tooltip);
    }

    restoreCardTooltip(element, tooltip) {
        tooltip.classList.remove('bigtop-card-tooltip-floating');
        tooltip.hidden = true;
        tooltip.style.left = '';
        tooltip.style.top = '';
        element.appendChild(tooltip);
    }

    hideAllCardTooltips() {
        document.querySelectorAll('.bigtop-card-tooltip-floating').forEach(tooltip => {
            const element = document.querySelector(`.bigtop-card-frame[data-card-id="${tooltip.dataset.cardId}"]`);
            if (element) {
                this.restoreCardTooltip(element, tooltip);
            } else {
                tooltip.remove();
            }
        });
    }

    updateCardElement(element, card) {
        const covered = (card.covered ?? []).map(Number);
        element.dataset.location = card.location;
        element.dataset.locationArg = card.locationArg;
        element.classList.toggle('bigtop-complete', card.location === 'completed');
        element.querySelectorAll('.bigtop-coin-slot').forEach(slot => {
            const isCovered = covered.includes(Number(slot.dataset.circleIndex));
            slot.classList.toggle('bigtop-covered', isCovered);
            slot.setAttribute('aria-label', `${_('Bid circle')} ${slot.dataset.bid}${isCovered ? ` — ${_('covered')}` : ''}`);
        });
    }

    updateCard(card) {
        const element = document.querySelector(`.bigtop-card-frame[data-card-id="${Number(card.id)}"]`);
        if (element) {
            this.updateCardElement(element, card);
        }
    }

    async animateAuctionPayment(playerId, bid) {
        const coinCount = Number(bid);
        const source = document.querySelector(`#bigtop-player-table-${playerId} .bigtop-behind`)
            ?? document.querySelector(`#bigtop-money-counter-${playerId}`)?.closest('.bigtop-player-bank')
            ?? document.querySelector(`#bigtop-player-table-${playerId} h3`);
        const target = document.querySelector('#bigtop-auction .bigtop-card-frame');
        if (!source || !target || coinCount <= 0
            || !this.bga.gameui.bgaAnimationsActive()
            || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        const sourceRect = source.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const startX = sourceRect.left + sourceRect.width / 2;
        const startY = sourceRect.top + sourceRect.height / 2;
        const deltaX = targetRect.left + targetRect.width / 2 - startX;
        const deltaY = targetRect.top + targetRect.height / 2 - startY;
        const coins = [];
        const animations = [];
        for (let index = 0; index < coinCount; index++) {
            const coin = document.createElement('span');
            coin.className = 'bigtop-payment-coin';
            coin.setAttribute('aria-hidden', 'true');
            Object.assign(coin.style, {
                left: `${startX}px`,
                top: `${startY}px`,
            });
            document.body.appendChild(coin);
            coins.push(coin);
            animations.push(coin.animate([
                { transform: 'translate(-50%, -50%) scale(1)', opacity: 0.9 },
                {
                    transform: `translate(${deltaX / 2}px, ${deltaY / 2 - 32}px) translate(-50%, -50%) scale(0.8)`,
                    opacity: 0.9,
                    offset: 0.5,
                },
                {
                    transform: `translate(${deltaX}px, ${deltaY}px) translate(-50%, -50%) scale(0.35)`,
                    opacity: 0,
                },
            ], {
                delay: index * 70,
                duration: 800,
                easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
                fill: 'both',
            }));
        }
        await Promise.all(animations.map(animation => animation.finished.catch(() => {})));
        coins.forEach(coin => coin.remove());
    }

    async animateCompletedCoins(playerId, cardId) {
        const element = document.querySelector(`.bigtop-card-frame[data-card-id="${Number(cardId)}"]`);
        const slots = [...(element?.querySelectorAll('.bigtop-coin-slot.bigtop-covered') ?? [])];
        const target = document.querySelector(`#bigtop-player-table-${playerId} .bigtop-behind`)
            ?? this.bga.playerPanels.getElement(playerId)?.querySelector('.bigtop-player-bank')
            ?? document.querySelector(`#bigtop-player-table-${playerId} > h3`);
        if (!element || slots.length === 0 || !target
            || !this.bga.gameui.bgaAnimationsActive()
            || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        const targetRect = target.getBoundingClientRect();
        const targetX = targetRect.left + targetRect.width / 2;
        const targetY = targetRect.top + targetRect.height / 2;
        const coins = [];
        const animations = [];
        slots.forEach((slot, index) => {
            const rect = slot.getBoundingClientRect();
            const startX = rect.left + rect.width / 2;
            const startY = rect.top + rect.height / 2;
            const deltaX = targetX - startX;
            const deltaY = targetY - startY;
            const coin = document.createElement('span');
            coin.className = 'bigtop-payment-coin bigtop-completion-coin';
            coin.setAttribute('aria-hidden', 'true');
            Object.assign(coin.style, {
                left: `${startX}px`,
                top: `${startY}px`,
            });
            document.body.appendChild(coin);
            coins.push(coin);
            slot.style.visibility = 'hidden';
            animations.push(coin.animate([
                { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
                {
                    transform: `translate(${deltaX / 2}px, ${deltaY / 2 - 36}px) translate(-50%, -50%) scale(0.85)`,
                    opacity: 1,
                    offset: 0.5,
                },
                {
                    transform: `translate(${deltaX}px, ${deltaY}px) translate(-50%, -50%) scale(0.3)`,
                    opacity: 0,
                },
            ], {
                delay: index * 70,
                duration: 700,
                easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
                fill: 'both',
            }));
        });

        await Promise.all(animations.map(animation => animation.finished.catch(() => {})));
        coins.forEach(coin => coin.remove());
        slots.forEach(slot => { slot.style.visibility = ''; });
    }

    moveCard(card, targetId) {
        this.hideAllCardTooltips();
        let element = document.querySelector(`.bigtop-card-frame[data-card-id="${Number(card.id)}"]`);
        if (!element) {
            element = this.createCard(card);
        } else {
            this.updateCardElement(element, card);
        }

        const target = document.getElementById(targetId);
        const sourceId = element.parentElement?.id;
        const animatedRoute = (sourceId === 'bigtop-hand' && targetId === 'bigtop-auction')
            || (sourceId === 'bigtop-auction' && targetId.startsWith('bigtop-attractions-'))
            || (sourceId?.startsWith('bigtop-attractions-') && targetId.startsWith('bigtop-completed-'));
        const shouldAnimate = animatedRoute
            && this.bga.gameui.bgaAnimationsActive()
            && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!shouldAnimate) {
            target.appendChild(element);
            this.updatePlayerSliderHeight();
            return;
        }

        const start = element.getBoundingClientRect();
        const flyingCard = element.cloneNode(true);
        flyingCard.classList.add('bigtop-card-flight');
        flyingCard.removeAttribute('data-card-id');
        flyingCard.removeAttribute('aria-describedby');
        flyingCard.setAttribute('aria-hidden', 'true');
        flyingCard.inert = true;
        flyingCard.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
        Object.assign(flyingCard.style, {
            height: `${start.height}px`,
            left: `${start.left}px`,
            top: `${start.top}px`,
            width: `${start.width}px`,
        });

        const previousVisibility = element.style.visibility;
        element.style.visibility = 'hidden';
        target.appendChild(element);
        this.updatePlayerSliderHeight();
        const completedContent = target.closest('.bigtop-completed-content');
        const collapsedTarget = targetId.startsWith('bigtop-completed-') && completedContent?.hidden;
        let end = element.getBoundingClientRect();
        if (collapsedTarget) {
            const headingRect = target.closest('.bigtop-completed-area')
                .querySelector('.bigtop-completed-heading').getBoundingClientRect();
            const width = start.width * 0.35;
            end = {
                left: headingRect.left + headingRect.width / 2 - width / 2,
                top: headingRect.top + headingRect.height / 2 - start.height * 0.35 / 2,
                width,
            };
        }
        document.body.appendChild(flyingCard);

        const deltaX = end.left - start.left;
        const deltaY = end.top - start.top;
        const finalScale = end.width / start.width;
        const middleScale = 1 + (finalScale - 1) / 2 + 0.08;
        const animation = flyingCard.animate([
            { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)', opacity: 1 },
            {
                transform: `translate3d(${deltaX / 2}px, ${deltaY / 2 - 48}px, 0) scale(${middleScale}) rotate(-4deg)`,
                opacity: 1,
                offset: 0.5,
            },
            {
                transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(${finalScale}) rotate(0deg)`,
                opacity: collapsedTarget ? 0 : 1,
            },
        ], {
            duration: 650,
            easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
        });
        const finish = () => {
            flyingCard.remove();
            element.style.visibility = previousVisibility;
        };
        return animation.finished.then(finish, finish);
    }

    getBehindMoney() {
        const playerId = this.bga.players.getCurrentPlayerId();
        const total = this.moneyCounters[playerId]?.getValue() ?? 0;
        const onCards = document.querySelectorAll(`#bigtop-attractions-${playerId} .bigtop-coin-slot.bigtop-covered`).length;
        return total - onCards;
    }

    updateBehindMoney() {
        document.getElementById('bigtop-behind-counter').textContent = this.getBehindMoney();
    }

    animateBehindMoneyDecrease(startValue, endValue) {
        if (!this.bga.gameui.bgaAnimationsActive()
            || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            this.updateBehindMoney();
            return;
        }

        const element = document.getElementById('bigtop-behind-counter');
        const startedAt = performance.now();
        return new Promise(resolve => {
            const update = now => {
                const progress = Math.min(1, (now - startedAt) / 600);
                const eased = 1 - Math.pow(1 - progress, 3);
                element.textContent = Math.round(startValue + (endValue - startValue) * eased);
                if (progress < 1) {
                    requestAnimationFrame(update);
                } else {
                    this.updateBehindMoney();
                    resolve();
                }
            };
            requestAnimationFrame(update);
        });
    }

    updateAuctionVisibility() {
        const auction = document.getElementById('bigtop-auction');
        const hasAuction = auction.children.length > 0;
        document.getElementById('bigtop-auction-area').hidden = !hasAuction;
        if (!hasAuction) {
            this.updateAuctionPasses([], false);
        }
    }

    updateAuctionPasses(playerIds, animate = true) {
        const area = document.getElementById('bigtop-auction-passes');
        const list = document.getElementById('bigtop-auction-passed-players');
        const items = [];
        playerIds.forEach(playerId => {
            const player = this.gamedatas.players[playerId];
            if (!player) {
                return;
            }
            const item = document.createElement('li');
            item.textContent = player.name;
            item.dataset.playerId = player.id;
            if (player.color) {
                item.style.color = `#${player.color.replace(/^#/, '')}`;
            }
            items.push(item);
        });
        list.replaceChildren(...items);

        this.auctionPassesAnimation?.cancel();
        this.auctionPassesAnimation = null;
        const wasHidden = area.hidden;
        const shouldShow = items.length > 0;
        const shouldAnimate = animate
            && this.bga.gameui.bgaAnimationsActive()
            && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!shouldAnimate) {
            area.hidden = !shouldShow;
            return Promise.resolve();
        }

        if (!shouldShow) {
            if (wasHidden) {
                return Promise.resolve();
            }
            const animation = area.animate([
                { opacity: 1, translate: '0 0' },
                { opacity: 0, translate: '12px 0' },
            ], { duration: 200, easing: 'ease-in', fill: 'forwards' });
            this.auctionPassesAnimation = animation;
            return animation.finished.catch(() => {}).then(() => {
                if (this.auctionPassesAnimation !== animation) {
                    return;
                }
                area.hidden = true;
                animation.cancel();
                this.auctionPassesAnimation = null;
            });
        }

        area.hidden = false;
        if (!wasHidden) {
            return Promise.resolve();
        }
        const animation = area.animate([
            { opacity: 0, translate: '12px 0' },
            { opacity: 1, translate: '0 0' },
        ], { duration: 260, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)', fill: 'forwards' });
        this.auctionPassesAnimation = animation;
        return animation.finished.catch(() => {}).then(() => {
            if (this.auctionPassesAnimation !== animation) {
                return;
            }
            animation.cancel();
            this.auctionPassesAnimation = null;
        });
    }

    updateBid(currentBid, highBidder) {
        const element = document.getElementById('bigtop-current-bid');
        const bid = Number(currentBid);
        if (!bid) {
            element.textContent = _('No bids yet');
            return;
        }
        const player = this.gamedatas.players[highBidder];
        const playerName = document.createElement('span');
        playerName.textContent = player?.name ?? '';
        if (player?.color) {
            playerName.style.color = `#${player.color.replace(/^#/, '')}`;
        }
        element.replaceChildren(
            document.createTextNode(`${_('Current bid')}: ${bid} — `),
            playerName,
        );
    }

    notif_scoringFinalized(args) {
        this.gamedatas.scoringFinished = true;
        this.updateScoring(args.scoring);
        this.showCurrentScoring();
    }

    notif_moneyChanged(args) {
        const playerId = this.bga.players.getCurrentPlayerId();
        const value = Number(args.value);
        const previousValue = this.moneyCounters[playerId]?.getValue() ?? value;
        const previousBehind = this.getBehindMoney();
        this.moneyCounters[playerId]?.toValue(value);
        if (value < previousValue) {
            const onCards = previousValue - previousBehind;
            return this.animateBehindMoneyDecrease(previousBehind, value - onCards);
        }
        this.updateBehindMoney();
    }

    notif_cardDrawn(args) {
        this.updateAuctioneer(args.player_id);
        document.getElementById('bigtop-deck-count').textContent = args.deckCount;
        if (args.card) {
            document.getElementById('bigtop-hand').appendChild(this.createCard(args.card));
        }
    }

    notif_gameEndDrawn(args) {
        this.updateAuctioneer(args.player_id);
        document.getElementById('bigtop-deck-count').textContent = args.deckCount;
        const movement = this.moveCard(args.card, 'bigtop-auction');
        this.updateBid(0, null);
        this.updateAuctionPasses([], false);
        this.updateAuctionVisibility();
        document.getElementById('bigtop-bid-controls').hidden = true;
        return movement;
    }

    notif_effectCardDrawn(args) {
        document.getElementById('bigtop-deck-count').textContent = args.deckCount;
    }

    notif_auctionCard(args) {
        this.updateAuctionPasses([], false);
        document.getElementById('bigtop-auction-area').hidden = false;
        const movement = this.moveCard(args.card, 'bigtop-auction');
        this.updateBid(0, null);
        return movement;
    }

    notif_bidMade(args) {
        this.updateBid(args.bid, args.player_id);
    }

    notif_auctionPass(args) {
        this.updateAuctionPasses(args.passedPlayers);
    }

    notif_coinPlaced(args) {
        const element = document.querySelector(`.bigtop-card-frame[data-card-id="${Number(args.card.id)}"]`);
        const previouslyCovered = new Set([...(element?.querySelectorAll('.bigtop-coin-slot.bigtop-covered') ?? [])]
            .map(slot => Number(slot.dataset.circleIndex)));
        this.updateCard(args.card);
        if (element && args.card.location === 'auction'
            && this.bga.gameui.bgaAnimationsActive()
            && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            element.querySelectorAll('.bigtop-coin-slot.bigtop-covered').forEach(slot => {
                if (previouslyCovered.has(Number(slot.dataset.circleIndex))) {
                    return;
                }
                slot.animate([
                    { opacity: 0, transform: 'translate(-50%, -50%) scale(0.2)' },
                    { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
                ], {
                    duration: 420,
                    easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
                });
            });
        }
        this.updateScoring(args.scoring);
        this.updateBehindMoney();
    }

    notif_coinRemoved(args) {
        this.updateCard(args.card);
        this.updateScoring(args.scoring);
        this.updateBehindMoney();
    }

    async notif_attractionCompleted(args) {
        this.updateScoring(args.scoring);
        await this.animateCompletedCoins(args.player_id, args.card.id);
        const movement = this.moveCard(args.card, `bigtop-completed-${args.player_id}`);
        this.updateBehindMoney();
        await movement;
        this.updateCompletedCount(args.player_id);
    }

    async notif_auctionWon(args) {
        this.updateScoring(args.scoring);
        const passesAnimation = this.updateAuctionPasses([]);
        await Promise.all([this.animateAuctionPayment(args.player_id, args.bid), passesAnimation]);
        const movement = this.moveCard(args.card, `bigtop-attractions-${args.player_id}`);
        this.updateAuctionVisibility();
        this.updateBehindMoney();
        return movement;
    }

    async notif_auctionDiscarded(args) {
        this.hideAllCardTooltips();
        await this.updateAuctionPasses([]);
        document.querySelector(`.bigtop-card-frame[data-card-id="${Number(args.card.id)}"]`)?.remove();
        this.updateAuctionVisibility();
    }
}
