from typing import Dict

from backend.app.recreation.strategies.base import BaseRecreationStrategy
from backend.app.recreation.strategies.spec_based import SpecBasedStrategy
from backend.app.recreation.strategies.spec_visual import SpecVisualStrategy
from backend.app.recreation.strategies.token_transfer import TokenTransferStrategy

STRATEGIES: Dict[str, BaseRecreationStrategy] = {
    "spec_based": SpecBasedStrategy(),
    "spec_visual": SpecVisualStrategy(),
    "token_transfer": TokenTransferStrategy(),
}


def get_strategy(strategy_id: str = "spec_based") -> BaseRecreationStrategy:
    return STRATEGIES.get((strategy_id or "spec_based").lower().strip(), STRATEGIES["spec_based"])


__all__ = [
    "BaseRecreationStrategy",
    "STRATEGIES",
    "SpecBasedStrategy",
    "SpecVisualStrategy",
    "TokenTransferStrategy",
    "get_strategy",
]
