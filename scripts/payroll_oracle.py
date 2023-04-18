#!/usr/bin/env python3
"""Independent Python Decimal oracle. All values and brackets are illustrative."""
import json, sys
from decimal import Decimal, ROUND_HALF_EVEN, getcontext
getcontext().prec = 40

def calculate(gross, rules):
    g, previous, tax = Decimal(gross), Decimal(0), Decimal(0)
    for band in rules['bands']:
