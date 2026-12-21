-- Collection audit only. Safe to run in either Supabase SQL editor.
-- One read-only SELECT. No tables, functions, permissions or data are changed.
-- Return aggregate counts only. No names, account details or raw pulls are exported.
--
-- Collection definition: a current active, non-prize car with at least one
-- non-legacy pull that resolves to exactly one master car. Never infer ownership
-- from a name/RQ alone. Exact IDs, verified aliases, RIDs and GUIDs are checked
-- together; conflicting identities are counted for review.
WITH active_pulls AS (
    SELECT id, car_id, car_name, car_rq, car_rarity
    FROM public.pulls
    WHERE is_legacy IS NOT TRUE
),
identifiers AS (
    SELECT DISTINCT car_id AS identifier
    FROM active_pulls
    WHERE car_id IS NOT NULL AND trim(car_id) <> ''
),
-- Same reviewed catalogue keys as app.js. No inserts into the protected alias
-- table. Keep BOTH candidates when the database disagrees so conflicts surface.
reviewed_aliases(historical_id, car_id) AS (
    VALUES
        ('AC_Ace_2.6_1961', 'AC_Ace_26_1961'),
        ('Alfa_Romeo_156_2.5_V6_1998', 'Alfa_Romeo_156_25_V6_1998'),
        ('Alfa_Romeo_166_Ti_3.2_V6_24V_2003', 'Alfa_Romeo_166_Ti_32_V6_24V_2003'),
        ('Alfa_Romeo_33_1.5_4x4_Giardinetta_1984', 'Alfa_Romeo_33_15_4x4_Giardinetta__1984'),
        ('Alfa_Romeo_Alfa_6_1983', 'Alfa_Romeo_Alfa_6_1980'),
        ('Alfa_Romeo_Alfetta_2.0i_CEM_1983', 'Alfa_Romeo_Alfetta_20i_CEM__1983'),
        ('Alfa_Romeo_Alfetta_GTV_2000_Turbodelta_1979', 'Alfa_Romeo_Alfetta_GTV_2000_Turbodelta__1979'),
        ('Alfa_Romeo_Giulietta_2.0_Turbo_Autodelta_1983', 'Alfa_Romeo_Giulietta_20_Turbo_Autodelta__1983'),
        ('Audi_200_quattro_(C3)_1985', 'Audi_200_quattro_C3_1985'),
        ('Audi_80_1.8_S_(B3)_1986', 'Audi_80_18_S_B3_1986'),
        ('Audi_80_2.8_quattro_(B4)_1993', 'Audi_80_28_quattro_B4_1993'),
        ('Audi_90_quattro_2.3_20V_(B2)_1989', 'Audi_90_quattro_23_20V_B2_1989'),
        ('Audi_A6_Avant_2.5_TDI_(C4)_1996', 'Audi_A6_Avant_25_TDI_C4_1996'),
        ('Buick_Reatta_Convertible_1990', 'Buick_Reatta_1988'),
        ('Buick_Riviera_T-Type_1983', 'Buick_Riviera_TType_1983'),
        ('Buick_Verano_GS_2016', 'Buick_VeranoGS_2016'),
        ('Buick_XP-300_1951', 'Buick_XP300_1951'),
        ('Chevrolet_Camaro_Z/28_1977', 'Chevrolet_Camaro_Z28_1977'),
        ('Chevrolet_Lacetti_2005', 'Chevrolet_Lacetti_2004'),
        ('Chrysler_Centura_(KB)_1975', 'Chrysler_Centura_KB_1975'),
        ('Chrysler_D’Elegance_1952', 'Chrysler_D_Elegance_1952'),
        ('Chrysler_Valiant_Charger_R/T_Six_Pack_(VH)_1971', 'Chrysler_Valiant_Charger_RT_Six_Pack_VH_1971'),
        ('Chrysler_by_Chrysler_360_(CH)_1971', 'Chrysler_by_Chrysler_360_CH_1971'),
        ('Citroen_C-Buggy_2006', 'Citroen_CBuggy_2006'),
        ('Citroen_C1_VTi_68_2016', 'Citroen_C1_VTi_68_2015'),
        ('Citroen_C3-XR_2019', 'Citroen_C3XR_2019'),
        ('Citroen_C5_Tourer_2.2_HDi_2005', 'Citroen_C5_Tourer_22_HDi_2005'),
        ('Citroen_DS4_2.0_HDi_2011', 'Citroen_DS4_20_HDi_2011'),
        ('Citroen_DS_5_2012', 'DS_5_2012'),
        ('Citroen_SpaceTourer_4x4_E_2017', 'Citroen_SpaceTourer_3x3_E_2017'),
        ('Citroen_XM_V6_24V_1990', 'Citroen_XM_V6_24V_1989'),
        ('Citroen_Xsara_1.8i_16V_1999', 'Citroen_Xsara_18i_16V_1999'),
        ('Citroen_e-C4_X_2021', 'Citroen_eC4_X_2021'),
        ('DS_3_Cabrio_2016', 'DS_3_Convertible_2016'),
        ('DS_6_2015', 'DS_DS_6_2015'),
        ('Dodge_Dakota_R/T_1998', 'Dodge_Dakota_RT_1998'),
        ('Fiat_500X_2.4_2015', 'Fiat_500X_24_2015'),
        ('Fiat_500_Barbie_2009', 'Fiat_500_12_2008_$C'),
        ('Fiat_Argo_1.0_2017', 'Fiat_Argo_10_2017'),
        ('Fiat_Argo_1.3_2017', 'Fiat_Argo_13_2017'),
        ('Fiat_Argo_Trekking_1.3_2019', 'Fiat_Argo_Trekking_13_2019'),
        ('Fiat_Cronos_1.8_2018', 'Fiat_Cronos_18_2018'),
        ('Fiat_E-Doblo_2022', 'Fiat_EDoblo_2022'),
        ('Fiat_Freemont_3.6_24v_AWD_2015', 'Fiat_Freemont_36_24v_AWD_2015'),
        ('Fiat_Freemont_Black_Code_2.0_2014', 'Fiat_Freemont_Black_Code_20_2014'),
        ('Fiat_Grand_Siena_1.6_2012', 'Fiat_Grand_Siena_16_2012'),
        ('Fiat_Idea_1.4_2004', 'Fiat_Idea_14_2004'),
        ('Fiat_Multipla_1.9_JTD_2006', 'Fiat_Multipla_19_JTD_2006'),
        ('Fiat_Palio_D_ELX_1.9_2004', 'Fiat_Palio_D_ELX_19_2004'),
        ('Fiat_Pulse_1.3_2022', 'Fiat_Pulse_13_2022'),
        ('Fiat_Tipo_2.0_Sedicivalvole_1991', 'Fiat_Tipo_2.0_Sedicivalvole_1988'),
        ('Fiat_Tipo_2.0_i.e.16V_1991', 'Fiat_Tipo_20_ie16V_1991'),
        ('Fiat_Titano_2.2_2024', 'Fiat_Titano_22_2024'),
        ('Fiat_Toro_1.3_Turbo_Flex_2026', 'Fiat_Toro_13_Turbo_Flex_2026'),
        ('Fiat_Toro_2.2_Diesel_2026', 'Fiat_Toro_22_Diesel_2026'),
        ('Fiat_Uno_Turbo_i.e._1991', 'Fiat_Uno_Turbo_ie_1991'),
        ('Ford_Airstream_2007', 'Ford_Airstream_Concept_2007'),
        ('Ford_Corcel_GT_(1.3)_1969', 'Ford_Corcel_GT_13_1969'),
        ('Ford_E-Transit_Courier_100kW_2024', 'Ford_ETransit_Courier_100kW_2024'),
        ('Ford_Edge_L_2.0_EcoBoost_2023', 'Ford_Edge_L_20_EcoBoost_2023'),
        ('Ford_FPV_F6_R-spec_Typhoon_2007', 'Ford_FPV_F6_Rspec_Typhoon_2007'),
        ('Ford_Fiesta_1.0_2022', 'Ford_Fiesta_10_2022'),
        ('Ford_Focus_Active_1.5_EcoBlue_2020', 'Ford_Focus_Active_15_EcoBlue_2020'),
        ('Ford_Fusion_2.0_EcoBoost_2017', 'Ford_Fusion_20_EcoBoost_2017'),
        ('Ford_LTD_1983', 'Ford_LTD_1986'),
        ('Ford_Mondeo_Estate_2004', 'Ford_Mondeo_2004'),
        ('Ford_Taurus_2.0_EcoBoost_2016', 'Ford_Taurus_20_EcoBoost_2016'),
        ('Ford_Transit_Custom_Trail_2.0_EcoBlue_2021', 'Ford_Transit_Custom_Trail_20_EcoBlue_2021'),
        ('Geo_Tracker_4-Door_1996', 'Geo_Tracker_4Door_1996'),
        ('Holden_Commodore_SS_Group_A_(VL)_1986', 'Holden_Commodore_SS_Group_A_VL_1986'),
        ('Holden_HDT_Commodore_SS_Group_A_(VK)_1985', 'Holden_HDT_Commodore_SS_Group_A_VK_1985'),
        ('Holden_HSV_Clubsport_(VS)_1995', 'Holden_HSV_Clubsport_VS_1995'),
        ('Holden_HSV_Clubsport_R8_(VF)_2015', 'Holden_HSV_Clubsport_R8_VF_2015'),
        ('Holden_Monaro_CV8_(V2)_2001', 'Holden_Monaro_CV8_V2_2001'),
        ('Holden_Monaro_GTS_350_(HT)_1969', 'Holden_Monaro_GTS_350_HT_1969'),
        ('Holden_Torana_SS_A9X_Hatchback_(LX)_1977', 'Holden_Torana_SS_A9X_Hatchback_LX_1977'),
        ('Honda_Accord_Aerodeck_2.0_1985', 'Honda_Accord_Aerodeck_20__1985'),
        ('Honda_CR-V_e:HEV_2.0_2023', 'Honda_CRV_eHEV_20_2023'),
        ('Honda_CR-X_del_Sol_Si_1993', 'Honda_CRX_del_Sol_Si_1993'),
        ('Honda_Civic_1.8_i-VTEC_2015', 'Honda_Civic_18_iVTEC_2015'),
        ('Honda_Jazz_Crosstar_e:HEV_2020', 'Honda_Jazz_Crosstar_eHEV_2020'),
        ('Honda_Jazz_e:HEV_2022', 'Honda_Jazz_eHEV_2022'),
        ('Hyundai_Kona_1.0T_2024', 'Hyundai_Kona_10T_2024'),
        ('Hyundai_Tucson_N_Line_1.6T_MHEV_2021', 'Hyundai_Tucson_N_Line_16T_MHEV_2021'),
        ('Hyundai_i10_1.0_T-GDI_N_Line_2020', 'Hyundai_i10_10_TGDI_N_Line_2020'),
        ('Infiniti_G20t_(P11)_1999', 'Infiniti_G20t_P11_1999'),
        ('Lancia_Diàlogos_1998', 'Lancia_Dialogos_1998'),
        ('Lancia_Thesis_3.2_V6_24v_2002', 'Lancia_Thesis_32_V6_24v_2002'),
        ('Land_Rover_Velar_2018', 'Land_Rover_Range_Rover_Velar_2018'),
        ('Lincoln_Zephyr_2004', 'Lincoln_Zephyr_Concept_2004'),
        ('Maserati_2.24V_1988', 'Maserati_224V_1988'),
        ('Maserati_Touring_Sciàdipersia_2018', 'Maserati_Touring_Sciadipersia_2018'),
        ('Mazda_6_2.0_2008', 'Mazda_6_20_2008'),
        ('Mazda_CX-5_Urban_2012', 'Mazda_CX5_Urban_2012'),
        ('Mazda_Cosmo_Turbo_(HB)_1986', 'Mazda_Cosmo_Turbo_HB_1986'),
        ('Mazda_Demio_A-Spec_2003', 'Mazda_Demio_ASpec_2003'),
        ('Mazda_HR-X2_1993', 'Mazda_HRX2_1993'),
        ('Mazda_MX-5_RF_1.5_2022', 'Mazda_MX5_RF_15_2022'),
        ('Mazda_RX-3_GSII_1973', 'Mazda_RX3_GSII_1973'),
        ('Mitsubishi_Magna_VR-X_(TL)_2003', 'Mitsubishi_Magna_VRX_TL_2003'),
        ('Mitsubishi_Shogun_SG4_2011', 'Mitsubishi_Montero_SG4_2011'),
        ('Morgan_4/4_80th_Anniversary_Edition_2016', 'Morgan_44_80th_Anniversary_Edition_2016'),
        ('Nissan_200SX_SE-R_(B14)_1996', 'Nissan_200SX_SER_B14_1996'),
        ('Nissan_Fairlady_Z432_1969', 'Nissan_Fairlady_Z432R_1969'),
        ('Nissan_Laurel_(C33)_1988', 'Nissan_Laurel_C33_1988'),
        ('Nissan_Laurel_Club_S_Turbo_(C34)_1994', 'Nissan_Laurel_Club_S_Turbo_C34_1994'),
        ('Nissan_Laurel_Club_S_Turbo_(C35)_1999', 'Nissan_Laurel_Club_S_Turbo_C35_1999'),
        ('Nissan_March_(K12)_2005', 'Nissan_March_K12_2005'),
        ('Nissan_Sentra_SR_(B17)_2013', 'Nissan_Sentra_SR_B17_2013'),
        ('Nissan_Silvia_Grand_Prix_(S12)_1984', 'Nissan_Silvia_Grand_Prix_S12_1984'),
        ('Nissan_Skyline_2000GT-R_(KPGC110)_1973', 'Nissan_Skyline_2000GTR_KPGC110_1973'),
        ('Nissan_Skyline_4-door_Hardtop_GTS_Twin-cam_24V_Turbo_(R31)_1987', 'Nissan_Skyline_4door_Hardtop_GTS_Twincam_24V_Turbo_R31_1987'),
        ('Nissan_Skyline_Coupe_GTS25t_Type_M_(R33)_1993', 'Nissan_Skyline_Coupe_GTS25t_Type_M_R33_1993'),
        ('Oldsmobile_Aurora_4.0_2001', 'Oldsmobile_Aurora_40_2001'),
        ('Peugeot_205_Rallye_1989', 'Peugeot_205_Rallye_1988'),
        ('Peugeot_306_Estate_2.0_HDi_2000', 'Peugeot_306_Estate_20_HDi_2000'),
        ('Peugeot_309_GTi_1987', 'Peugeot_309_GTi_1986'),
        ('Peugeot_405_Mi16_1988', 'Peugeot_405_Mi16_1987'),
        ('Peugeot_407_2.0_HDi_2005', 'Peugeot_407_20_HDi_2005'),
        ('Peugeot_504_Cabriolet_Phase_II_V6_1976', 'Peugeot_504_Cabriole_tPhase_II_V6_1976'),
        ('Peugeot_508_SW_1.6_225_Hybrid_2023', 'Peugeot_508_SW_16_225_Hybrid_2023'),
        ('Peugeot_e-2008_GT_2021', 'Peugeot_e2008_GT_2021'),
        ('Renault_3.5l_V6_Espace_2002', 'Renault_3.5l_V6_Espace_MK4_2002'),
        ('Renault_Clio_1.8_16v_1991', 'Renault_Clio_18_16v_1991'),
        ('Renault_Clio_Baccara_1.8_Auto_1991', 'Renault_Clio_Baccara_18_Auto_1991'),
        ('Renault_Clio_E-Tech_Hybrid_140_2021', 'Renault_Clio_ETech_Hybrid_140_2021'),
        ('Renault_Espace_3.0_V6_1997', 'Renault_Espace_30_V6__1997'),
        ('Renault_Kangoo_E-Tech_Van_2023', 'Renault_Kangoo_ETech_Van_2023'),
        ('Renault_Kangoo_Trekka_1.9DCi_2002', 'Renault_Kangoo_Trekka_19DCi_2002'),
        ('Renault_Kwid_0.8_SCe_2016', 'Renault_Kwid_08_SCe_2016'),
        ('Renault_Mégane_Sport_Tourer_1.6_E-Tech_Hybrid_2023', 'Renault_Megane_Sport_Tourer_16_ETech_Hybrid_2023'),
        ('Renault_Mégane_TCe_140_2021', 'Renault_Megane_TCe_140_2021'),
        ('Renault_Triber_1.0_2020', 'Renault_Triber_10__2020'),
        ('Renault_Zoe_Z.E_2009', 'Renault_Zoe_ZE__2009'),
        ('Skoda_Citigo_1.0_MPI_SE_L_2013', 'Skoda_Citigo_10_MPI_SE_L_2013'),
        ('Skoda_Fabia_Hatchback_1.0_TSI_2018', 'Skoda_Fabia_Hatchback_10_TSI_2018'),
        ('Skoda_Fabia_Monte_Carlo_1.4_TDI_2015', 'Skoda_Fabia_Monte_Carlo_14_TDI_2015'),
        ('Skoda_Kamiq_1.5_TSI_2019', 'Skoda_Kamiq_15_TSI_2019'),
        ('Skoda_Octavia_Estate_1.8_T_1998', 'Skoda_Octavia_Estate_18_T_1998'),
        ('Skoda_Rapid_Saloon_1.2_TSI_2015', 'Skoda_Rapid_Saloon_12_TSI_2015'),
        ('Skoda_Superb_Saloon_2.8_V6_2002', 'Skoda_Superb_Saloon_28_V6_2002'),
        ('Suzuki_Kizashi_Apex_Turbo_Concept_2011', 'Suzuki_Kizashi_Apex_Turbo_Concept__2011'),
        ('Suzuki_Swift_1.2_DUALJET_SHVS_ALLGRIP_2017', 'Suzuki_Swift_12_DUALJET_SHVS_ALLGRIP_2017'),
        ('Suzuki_Swift_1.5_SZ4_2010', 'Suzuki_Swift_15_SZ4_2010'),
        ('TVR_Tasmin_280i_2+2_Coupe_1981', 'TVR_Tasmin_280i_22_Coupe_1981'),
        ('Vauxhall_Agila_1.2i_2001', 'Vauxhall_Agila_12i__2001'),
        ('Vauxhall_Ascona_400_1979', 'Vauxhall_Opel_Ascona_400_1979'),
        ('Vauxhall_Corsa_1.8_SRi_2005', 'Vauxhall_Corsa_18_SRi_2005'),
        ('Vauxhall_GT_2016', 'Vauxhall_Opel_GT_Concept_2016'),
        ('Vauxhall_Insignia_Country_Tourer_2013', 'Vauxhall_Opel_Insignia_Country_Tourer_2013'),
        ('Vauxhall_Kadett_GT/E_1975', 'Vauxhall_Opel_Kadett_GTE_1975'),
        ('Vauxhall_Vectra_GSi_1988', 'Vauxhall_Opel_Vectra_GSi_1988'),
        ('Volkswagen_Atlas_3.6_VR6_FSI_2018', 'Volkswagen_Atlas_36_VR6_FSI_2018'),
        ('Volkswagen_Atlas_Cross_Sport_2.0_TSI_2021', 'Volkswagen_Atlas_Cross_Sport_20_TSI_2021'),
        ('Volkswagen_Beetle_2.5_2012', 'Volkswagen_Beetle_25_2012'),
        ('Volkswagen_Beetle_Dune_2.0_TDI_2016', 'Volkswagen_Beetle_Dune_20_TDI_2016'),
        ('Volkswagen_Beetle_Dune_Cabriolet_1.2_TSI_2016', 'Volkswagen_Beetle_Dune_Cabriolet_12_TSI_2016'),
        ('Volkswagen_California_2.0_TDI_4MOTION_2020', 'Volkswagen_California_20_TDI_4MOTION_2020'),
        ('Volkswagen_California_2.0_TSI_2024', 'Volkswagen_California_20_TSI_2024'),
        ('Volkswagen_Cross_Polo_1.2_TSI_2010', 'Volkswagen_Cross_Polo_12_TSI_2010'),
        ('Volkswagen_GT_up!_Concept_2011', 'Volkswagen_GT_up_Concept__2011'),
        ('Volkswagen_Golf_2.0_TDI_2008', 'Volkswagen_Golf_20_TDI_2008'),
        ('Volkswagen_Golf_Cabriolet_1.4_TSI_2011', 'Volkswagen_Golf_Cabriolet_14_TSI_2011'),
        ('Volkswagen_Golf_Estate_1.4_TSI_2015', 'Volkswagen_Golf_Estate_14_TSI_2015'),
        ('Volkswagen_Golf_Estate_2.0_TDI_2009', 'Volkswagen_Golf_Estate_20_TDI_2009'),
        ('Volkswagen_ID.7_GTX_2023', 'Volkswagen_ID7_GTX_2023'),
        ('Volkswagen_Lupo_1.4_16v_FSI_2000', 'Volkswagen_Lupo_14_16v_FSI_2000'),
        ('Volkswagen_New_Beetle_1.8T_1999', 'Volkswagen_New_Beetle_18T_1999'),
        ('Volkswagen_New_Beetle_2.5_2006', 'Volkswagen_New_Beetle_25_2006'),
        ('Volkswagen_Passat_1.5_TSI_eHybrid_2024', 'Volkswagen_Passat_15_TSI_eHybrid_2024'),
        ('Volkswagen_Passat_Alltrack_2.0_TDI_2015', 'Volkswagen_Passat_Alltrack_20_TDI_2015'),
        ('Volkswagen_Polo_1.9_TDI_1994', 'Volkswagen_Polo_19_TDI_1994'),
        ('Volkswagen_Scirocco_1.4_TSI_2008', 'Volkswagen_Scirocco_14_TSI_2008'),
        ('Volkswagen_Taigo_1.0_TSI_2022', 'Volkswagen_Taigo_10_TSI_2022'),
        ('Volkswagen_Touareg_3.6_FSI_2006', 'Volkswagen_Touareg_36_FSI_2006'),
        ('Volkswagen_Transporter_2.0_TSI_2017', 'Volkswagen_Transporter_20_TSI_2017'),
        ('Volkswagen_e-up!_2016', 'Volkswagen_eup_2016'),
        ('Volvo_960_2.5_Estate_1995', 'Volvo_960_25_Estate_1995')
),
all_aliases AS (
    SELECT historical_id, car_id FROM public.car_id_aliases
    UNION
    SELECT historical_id, car_id FROM reviewed_aliases
),
identity_candidates AS (
    SELECT i.identifier, c.id AS car_pk, 1 AS priority
    FROM identifiers i JOIN public.cars c ON c.id = i.identifier
    UNION ALL
    SELECT i.identifier, a.car_id AS car_pk, 2 AS priority
    FROM identifiers i
    JOIN all_aliases a ON a.historical_id = i.identifier
    JOIN public.cars c ON c.id = a.car_id
    UNION ALL
    SELECT i.identifier, c.id AS car_pk, 3 AS priority
    FROM identifiers i JOIN public.cars c ON c.rid = i.identifier
    UNION ALL
    SELECT i.identifier, c.id AS car_pk, 4 AS priority
    FROM identifiers i JOIN public.cars c ON c.guid = i.identifier
),
identity_resolution AS (
    SELECT identifier, count(DISTINCT car_pk) AS candidate_count,
           min(car_pk) AS car_pk, min(priority) AS priority
    FROM identity_candidates
    GROUP BY identifier
),
classified AS (
    SELECT p.*, c.id AS resolved_car_id, r.priority,
           CASE
               WHEN p.car_id IS NULL OR trim(p.car_id) = '' THEN 'missing_id'
               WHEN r.candidate_count IS NULL THEN 'unknown_id'
               WHEN r.candidate_count <> 1 THEN 'conflicting_id'
               WHEN c.is_active IS NOT TRUE THEN 'inactive'
               WHEN c.is_prize IS NOT FALSE THEN 'prize_or_unknown'
               ELSE 'eligible'
           END AS match_status
    FROM active_pulls p
    LEFT JOIN identity_resolution r ON p.car_id = r.identifier
    LEFT JOIN public.cars c ON r.candidate_count = 1 AND c.id = r.car_pk
),
pull_counts AS (
    SELECT resolved_car_id, count(*) AS pull_count
    FROM classified
    WHERE match_status = 'eligible'
    GROUP BY resolved_car_id
),
eligible_catalogue AS (
    SELECT c.id, c.rarity, coalesce(p.pull_count, 0) AS pull_count
    FROM public.cars c
    LEFT JOIN pull_counts p ON p.resolved_car_id = c.id
    WHERE c.is_active IS TRUE AND c.is_prize IS FALSE
),
totals AS (
    SELECT count(*) AS total, count(*) FILTER (WHERE pull_count > 0) AS collected,
           coalesce(sum(pull_count), 0) AS matched_pulls
    FROM eligible_catalogue
),
rarity_totals AS (
    SELECT coalesce(rarity, 'Unknown') AS rarity, count(*) AS total,
           count(*) FILTER (WHERE pull_count > 0) AS collected
    FROM eligible_catalogue
    GROUP BY coalesce(rarity, 'Unknown')
),
-- These are candidates for a later manual identity review, never counted
-- as collected. Current RQ/rarity may differ from the historical record.
name_candidates AS (
    SELECT name, rq, rarity, count(*) AS candidates
    FROM public.cars
    GROUP BY name, rq, rarity
),
unresolved AS (
    SELECT c.*, coalesce(n.candidates, 0) AS name_candidates
    FROM classified c
    LEFT JOIN name_candidates n
        ON c.car_name = n.name AND c.car_rq = n.rq AND c.car_rarity = n.rarity
    WHERE c.match_status IN ('missing_id', 'unknown_id', 'conflicting_id')
),
summary AS (
    SELECT '01 Catalogue' AS section, 'All master cars' AS metric, count(*) AS value FROM public.cars
    UNION ALL SELECT '01 Catalogue', 'Active packable cars', total FROM totals
    UNION ALL SELECT '01 Catalogue', 'Active prize cars', count(*) FROM public.cars WHERE is_active IS TRUE AND is_prize IS TRUE
    UNION ALL SELECT '01 Catalogue', 'Inactive or unknown activity', count(*) FROM public.cars WHERE is_active IS NOT TRUE
    UNION ALL SELECT '01 Catalogue', 'Active cars with unknown prize status', count(*) FROM public.cars WHERE is_active IS TRUE AND is_prize IS NULL
    UNION ALL SELECT '01 Catalogue', 'Cars missing source GUID or RID', count(*) FROM public.cars
        WHERE guid IS NULL OR trim(guid) = '' OR rid IS NULL OR trim(rid) = ''
    UNION ALL SELECT '02 Collection', 'Unique collected', collected FROM totals
    UNION ALL SELECT '02 Collection', 'Remaining (not yet confirmed collected)', total - collected FROM totals
    UNION ALL SELECT '02 Collection', 'Completion %', coalesce(round(100.0 * collected / nullif(total, 0), 2), 0) FROM totals
    UNION ALL SELECT '02 Collection', 'Confirmed duplicate pulls', matched_pulls - collected FROM totals
    UNION ALL SELECT '03 History', 'All pull rows', count(*) FROM public.pulls
    UNION ALL SELECT '03 History', 'Legacy rows excluded', count(*) FROM public.pulls WHERE is_legacy IS TRUE
    UNION ALL SELECT '03 History', 'Non-legacy pull rows', count(*) FROM active_pulls
    UNION ALL SELECT '03 History', 'Older pack_pulls rows (excluded)', count(*) FROM public.pack_pulls
    UNION ALL SELECT '04 Identity', 'Confirmed eligible pulls', count(*) FROM classified WHERE match_status = 'eligible'
    UNION ALL SELECT '04 Identity', 'Via direct master ID', count(*) FROM classified WHERE match_status = 'eligible' AND priority = 1
    UNION ALL SELECT '04 Identity', 'Via verified alias', count(*) FROM classified WHERE match_status = 'eligible' AND priority = 2
    UNION ALL SELECT '04 Identity', 'Via exact source RID', count(*) FROM classified WHERE match_status = 'eligible' AND priority = 3
    UNION ALL SELECT '04 Identity', 'Via exact source GUID', count(*) FROM classified WHERE match_status = 'eligible' AND priority = 4
    UNION ALL SELECT '04 Identity', 'Matched inactive cars', count(*) FROM classified WHERE match_status = 'inactive'
    UNION ALL SELECT '04 Identity', 'Matched prize or unknown prize cars', count(*) FROM classified WHERE match_status = 'prize_or_unknown'
    UNION ALL SELECT '04 Identity', 'Missing car ID', count(*) FROM classified WHERE match_status = 'missing_id'
    UNION ALL SELECT '04 Identity', 'Unknown car ID', count(*) FROM classified WHERE match_status = 'unknown_id'
    UNION ALL SELECT '04 Identity', 'Conflicting car ID', count(*) FROM classified WHERE match_status = 'conflicting_id'
    UNION ALL SELECT '05 Review', 'Unresolved rows (excluded from progress)', count(*) FROM unresolved
    UNION ALL SELECT '05 Review', 'Unresolved with one exact name/RQ/rarity candidate', count(*) FROM unresolved WHERE name_candidates = 1
    UNION ALL SELECT '05 Review', 'Unresolved with multiple exact candidates', count(*) FROM unresolved WHERE name_candidates > 1
    UNION ALL SELECT '05 Review', 'Unresolved with no exact candidate', count(*) FROM unresolved WHERE name_candidates = 0
    UNION ALL SELECT '06 Rarity', rarity || ' / total', total FROM rarity_totals
    UNION ALL SELECT '06 Rarity', rarity || ' / collected', collected FROM rarity_totals
    UNION ALL SELECT '06 Rarity', rarity || ' / remaining', total - collected FROM rarity_totals
)
SELECT section, metric, value FROM summary ORDER BY section, metric;
