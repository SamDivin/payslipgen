#!/usr/bin/env python3
"""Independent Python Decimal oracle. All values and brackets are illustrative."""
import json, sys
from decimal import Decimal, ROUND_HALF_EVEN, getcontext
getcontext().prec = 40

def calculate(gross, rules):
    g, previous, tax = Decimal(gross), Decimal(0), Decimal(0)
    for band in rules['bands']:
        top = g if band['upTo'] is None else min(g, Decimal(band['upTo']))
        tax += max(Decimal(0), top-previous) * Decimal(band['rate'])
        if band['upTo'] is not None:
            previous = Decimal(band['upTo'])
    rnd = lambda v: v.quantize(Decimal('1'), rounding=ROUND_HALF_EVEN)
    tax, pension = rnd(tax), rnd(g*Decimal(rules['employeePensionRate']))
    return {'grossRwf':str(g),'incomeTaxRwf':str(tax),'employeePensionRwf':str(pension),'employerPensionRwf':str(rnd(g*Decimal(rules['employerPensionRate']))),'netRwf':str(g-tax-pension)}

if __name__ == '__main__':
    print(json.dumps([calculate(x['gross'],x['rules']) for x in json.load(sys.stdin)]))
