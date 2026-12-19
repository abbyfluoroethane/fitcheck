-- The fit value "loose" is now "relaxed", the store word for a roomy cut. "Loose" is also a
-- sizing value (fit status): how an item fits the user now.
UPDATE `item` SET `fit` = 'relaxed' WHERE `fit` = 'loose';
