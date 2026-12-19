-- The fit value "tight" is now "fitted". Fit is the cut of a garment, and "tight" read as how it
-- fits the wearer. One column holds fit for every item, variants and every section too.
UPDATE `item` SET `fit` = 'fitted' WHERE `fit` = 'tight';
